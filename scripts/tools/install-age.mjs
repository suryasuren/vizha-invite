import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
  chmod,
  rename,
} from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join, resolve } from "node:path";
const version = "1.3.2";
const platforms = {
  "darwin-arm64": [
    "darwin-arm64",
    "e2020b073c44f692685a24d6abc378817eb81ffaaf49fd0531ef8565f767f2f5",
  ],
  "linux-x64": [
    "linux-amd64",
    "cbe24006683f8eb669266162894b9a522a1af52f2665fbc63a4bb032ed26ac10",
  ],
};
const target = platforms[`${process.platform}-${process.arch}`];
if (!target) throw Error("Unsupported backup-tool platform");
const root = resolve(".local/tools");
await mkdir(root, { recursive: true, mode: 0o700 });
const destination = join(root, "age");
try {
  const installed = JSON.parse(
    await readFile(join(destination, "verified-install.json"), "utf8"),
  );
  if (installed.version === version && installed.archiveSha256 === target[1]) {
    for (const name of ["age", "age-keygen"]) {
      const bytes = await readFile(join(destination, name));
      if (
        createHash("sha256").update(bytes).digest("hex") !==
        installed.binaries[name]
      )
        throw Error("Installed backup tool changed");
    }
    console.log("Verified age " + version);
    process.exit(0);
  }
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const temporary = await mkdtemp(join(root, "age-install-"));
try {
  const response = await fetch(
    `https://github.com/FiloSottile/age/releases/download/v${version}/age-v${version}-${target[0]}.tar.gz`,
    { signal: AbortSignal.timeout(60000) },
  );
  if (!response.ok) throw Error("Backup-tool download failed");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 25 * 1024 * 1024)
      throw Error("Backup tool exceeds expected size");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (createHash("sha256").update(bytes).digest("hex") !== target[1])
    throw Error("Backup-tool checksum mismatch");
  const archive = join(temporary, "age.tar.gz");
  await writeFile(archive, bytes, { flag: "wx", mode: 0o600 });
  await promisify(execFile)(
    "tar",
    ["-xzf", archive, "-C", temporary, "age/age", "age/age-keygen"],
    { timeout: 10000, maxBuffer: 65536 },
  );
  const binaries = {};
  for (const name of ["age", "age-keygen"]) {
    const path = join(temporary, "age", name);
    await chmod(path, 0o700);
    binaries[name] = createHash("sha256")
      .update(await readFile(path))
      .digest("hex");
  }
  await writeFile(
    join(temporary, "age", "verified-install.json"),
    JSON.stringify({ version, archiveSha256: target[1], binaries }),
    { flag: "wx", mode: 0o600 },
  );
  await rename(join(temporary, "age"), destination);
  console.log("Installed verified age " + version);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
