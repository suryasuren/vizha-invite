import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  lstat,
  mkdir,
  open,
  readFile,
  realpath,
  rename,
  unlink,
} from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { uploadMultipart, maximumUploadBytes } from "./multipart.mjs";
import { createMultipartStorage } from "./r2-multipart-storage.mjs";

export function uploadJournal(filename) {
  return {
    async read() {
      let info;
      try {
        info = await lstat(filename);
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
      if (!info.isFile() || info.mode & 0o077 || info.size > 16384)
        throw Error("Unsafe upload checkpoint");
      return JSON.parse(await readFile(filename, "utf8"));
    },
    async write(value) {
      const temporary = `${filename}.${randomUUID()}.tmp`;
      const file = await open(temporary, "wx", 0o600);
      try {
        await file.writeFile(JSON.stringify(value) + "\n");
        await file.sync();
      } finally {
        await file.close();
      }
      try {
        await rename(temporary, filename);
      } catch (error) {
        await unlink(temporary).catch(() => {});
        throw error;
      }
    },
    async remove() {
      await unlink(filename).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    },
  };
}

export async function privateSource(root, requested) {
  if (
    typeof requested !== "string" ||
    !requested.startsWith("design-assets/") ||
    requested.includes("\\") ||
    requested.split("/").some((part) => !part || part === "." || part === "..")
  )
    throw Error("Specify a source below design-assets");
  const base = await realpath(root);
  const filename = path.join(base, requested);
  if (
    (await realpath(filename)) !== filename ||
    (await realpath(path.join(base, "design-assets"))) !==
      path.join(base, "design-assets")
  )
    throw Error("Source symlinks are not allowed");
  const info = await lstat(filename);
  if (!info.isFile() || !info.size || info.size > maximumUploadBytes)
    throw Error("Source must be a nonempty file no larger than 2 GiB");
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of createReadStream(filename)) {
    bytes += chunk.length;
    if (bytes > maximumUploadBytes)
      throw Error("Source exceeded its size limit");
    hash.update(chunk);
  }
  if (bytes !== info.size) throw Error("Source changed during hashing");
  const sha256 = hash.digest("hex");
  return {
    filename,
    identity: {
      bucket: "vizha-sources-staging",
      key: `sources/${sha256}/${path.basename(filename)}`,
      bytes,
      sha256,
      mimeType: "application/octet-stream",
    },
  };
}

async function main() {
  const [action, source, ...extra] = process.argv.slice(2);
  if (
    extra.length ||
    !["--upload-staging", "--abort-staging"].includes(action) ||
    !source
  )
    throw Error(
      "Use --upload-staging or --abort-staging with one design-assets source path",
    );
  const { filename, identity } = await privateSource(process.cwd(), source);
  const directory = path.resolve(".local/assets/uploads");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (
    (await realpath(directory)) !== directory ||
    (await lstat(directory)).mode & 0o077
  )
    throw Error(
      "Upload checkpoint directory must be private and not a symlink",
    );
  const statePath = path.join(
    directory,
    createHash("sha256").update(source).digest("hex") + ".json",
  );
  const lockPath = statePath + ".lock";
  const lock = await open(lockPath, "wx", 0o600).catch(() => {
    throw Error(
      "Upload already locked; after a forced kill verify the recorded process has stopped before removing its lock",
    );
  });
  let storage;
  const controller = new AbortController();
  const stop = () =>
    controller.abort(
      new DOMException(
        "Upload stopped; resume with the same command",
        "AbortError",
      ),
    );
  try {
    await lock.writeFile(JSON.stringify({ pid: process.pid, source }) + "\n");
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    const credentialsFile = ".local/assets/r2-credentials.json";
    const info = await lstat(credentialsFile);
    if (!info.isFile() || info.mode & 0o077)
      throw Error("R2 credentials must be a private regular file");
    const credentials = JSON.parse(await readFile(credentialsFile, "utf8"));
    if (
      !/^[a-f0-9]{32}$/.test(credentials.accessKeyId) ||
      !/^[a-f0-9]{64}$/.test(credentials.secretAccessKey)
    )
      throw Error("Invalid credential format");
    storage = await createMultipartStorage(credentials);
    const journal = uploadJournal(statePath);
    if (action === "--abort-staging") {
      const saved = await journal.read();
      if (
        saved &&
        (saved.identity?.bucket !== identity.bucket ||
          !saved.identity.key.startsWith(`sources/${saved.identity.sha256}/`) ||
          typeof saved.uploadId !== "string")
      )
        throw Error("Invalid upload checkpoint");
      if (saved)
        await storage.abort(saved.identity, saved.uploadId).catch((error) => {
          if (error.name !== "NoSuchUpload") throw error;
        });
      await journal.remove();
      console.log(JSON.stringify({ phase: "aborted" }));
      return;
    }
    await uploadMultipart({
      filename,
      identity,
      storage,
      journal,
      signal: controller.signal,
      progress: (value) => console.log(JSON.stringify(value)),
    });
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
    storage?.close();
    await lock.close();
    await unlink(lockPath);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    console.error(
      error.name === "AbortError"
        ? "Upload stopped. Run the same command to resume verified parts."
        : "Upload stopped without marking completion. Check the private checkpoint, credentials and source; existing objects are never overwritten.",
    );
    process.exitCode = 1;
  });
