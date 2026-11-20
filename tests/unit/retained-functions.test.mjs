import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  mkdtemp,
  mkdir,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { prepareRetainedFunctions } from "../../scripts/backend/prepare-retained-functions.mjs";

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "retained-functions-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const name = "___netlify-server-handler";
  const functions = path.join(root, ".netlify/functions");
  const internal = path.join(root, ".netlify/functions-internal", name);
  await mkdir(functions, { recursive: true });
  await mkdir(internal, { recursive: true });
  const archive = path.join(functions, `${name}.zip`);
  const bytes = Buffer.from("retained archive bytes");
  await writeFile(archive, bytes);
  await writeFile(path.join(internal, `${name}.mjs`), "export default {};\n");
  const manifestPath = path.join(functions, "manifest.json");
  const manifest = {
    version: 1,
    timestamp: 1,
    functions: [
      {
        name,
        path: "/old/build.zip",
        mainFile: "/old/handler.mjs",
        routes: [{ pattern: "/*" }],
      },
    ],
  };
  await writeFile(manifestPath, JSON.stringify(manifest));
  return {
    root,
    archive,
    bytes,
    manifestPath,
    manifest,
    digest: createHash("sha256").update(bytes).digest("hex"),
  };
}

test("retained function preparation relocates only manifest metadata", async (t) => {
  const f = await fixture(t);
  const result = await prepareRetainedFunctions(f.root, f.digest);
  const saved = JSON.parse(await readFile(f.manifestPath, "utf8"));
  assert.equal(result.originalTimestamp, 1);
  assert.equal(result.rebuilt, false);
  assert.ok(saved.timestamp > 1);
  assert.equal(saved.functions[0].path, await realpath(f.archive));
  assert.deepEqual(saved.functions[0].routes, f.manifest.functions[0].routes);
  assert.deepEqual(await readFile(f.archive), f.bytes);
});

test("changed retained bytes fail before manifest mutation", async (t) => {
  const f = await fixture(t);
  await writeFile(f.archive, "changed bytes");
  const before = await readFile(f.manifestPath);
  await assert.rejects(
    prepareRetainedFunctions(f.root, f.digest),
    /archive changed/,
  );
  assert.deepEqual(await readFile(f.manifestPath), before);
});

test("retained archives cannot redirect through a symlink", async (t) => {
  const f = await fixture(t);
  const other = path.join(f.root, "other.zip");
  await writeFile(other, f.bytes);
  await rm(f.archive);
  await symlink(other, f.archive);
  const before = await readFile(f.manifestPath);
  await assert.rejects(prepareRetainedFunctions(f.root, f.digest), /symlinks/);
  assert.deepEqual(await readFile(f.manifestPath), before);
});
