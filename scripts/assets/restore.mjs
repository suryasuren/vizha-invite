import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir, lstat, realpath } from "node:fs/promises";
import path from "node:path";
import archive from "../../docs/production-engineering/r2-source-archive.json" with { type: "json" };
import { accountId, buckets } from "./migrate.mjs";

async function main() {
  const requested = process.argv.slice(2);
  if (!requested.length)
    throw Error("Specify exact source paths from r2-source-archive.json");
  const objects = requested.map((source) => {
    const object = archive.objects.find((entry) => entry.source === source);
    if (
      !object ||
      !source.startsWith("design-assets/") ||
      source.split("/").some((part) => ["..", ".", ""].includes(part))
    )
      throw Error("Unknown source path");
    return object;
  });
  const credentialFile = ".local/assets/r2-credentials.json";
  const info = await lstat(credentialFile);
  if (!info.isFile() || (info.mode & 0o077) !== 0)
    throw Error("Private credential file must have mode 0600");
  const credentials = JSON.parse(await readFile(credentialFile, "utf8"));
  const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials,
    maxAttempts: 2,
  });
  const root = await realpath(process.cwd());
  try {
    for (const object of objects) {
      let parent = root;
      for (const part of object.source.split("/").slice(0, -1)) {
        parent = path.join(parent, part);
        await mkdir(parent, { recursive: true });
        if ((await realpath(parent)) !== parent)
          throw Error("Source directory symlink rejected");
      }
      const response = await client.send(
        new GetObjectCommand({ Bucket: buckets.private, Key: object.key }),
        { abortSignal: AbortSignal.timeout(60000) },
      );
      const chunks = [];
      let length = 0;
      for await (const chunk of response.Body) {
        length += chunk.length;
        if (length > object.bytes) {
          response.Body.destroy();
          throw Error("Archive size mismatch");
        }
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks);
      if (
        length !== object.bytes ||
        createHash("sha256").update(body).digest("hex") !== object.sha256
      )
        throw Error("Archive checksum mismatch");
      await writeFile(path.join(root, object.source), body, {
        flag: "wx",
        mode: 0o600,
      });
      console.log(
        JSON.stringify({
          restored: object.source,
          bytes: length,
          checksumVerified: true,
        }),
      );
    }
  } finally {
    client.destroy();
  }
}
main().catch(() => {
  console.error(
    "Source restoration stopped; verify the selected paths, private credentials and archive integrity. Existing files are never overwritten.",
  );
  process.exitCode = 1;
});
