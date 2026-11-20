import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export async function prepareRetainedFunctions(root, expectedSha256) {
  assert.match(expectedSha256, /^[a-f0-9]{64}$/, "Expected retained SHA-256");
  const directory = await realpath(root);
  const manifestPath = path.join(directory, ".netlify/functions/manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  assert.equal(manifest.version, 1, "Unsupported function manifest");
  assert.equal(
    manifest.functions?.length,
    1,
    "Expected one Next server function",
  );
  const fn = manifest.functions[0];
  assert.equal(fn.name, "___netlify-server-handler");
  const archive = path.join(directory, ".netlify/functions", `${fn.name}.zip`);
  const mainFile = path.join(
    directory,
    ".netlify/functions-internal",
    fn.name,
    `${fn.name}.mjs`,
  );
  for (const file of [manifestPath, archive, mainFile]) {
    assert.equal(
      await realpath(file),
      file,
      "Retained files must not be symlinks",
    );
  }
  const sha256 = createHash("sha256")
    .update(await readFile(archive))
    .digest("hex");
  assert.equal(sha256, expectedSha256, "Retained function archive changed");
  const originalTimestamp = manifest.timestamp;
  fn.path = archive;
  fn.mainFile = mainFile;
  // CLI 27.20.0 otherwise expires the cache and silently repackages the function.
  manifest.timestamp = Date.now();
  await writeFile(manifestPath, `${JSON.stringify(manifest)}\n`);
  return {
    status: "PASS",
    sha256,
    originalTimestamp,
    preparedAt: manifest.timestamp,
    rebuilt: false,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , root, sha256] = process.argv;
  assert.ok(
    root && sha256,
    "Usage: prepare-retained-functions.mjs ROOT SHA256",
  );
  console.log(JSON.stringify(await prepareRetainedFunctions(root, sha256)));
}
