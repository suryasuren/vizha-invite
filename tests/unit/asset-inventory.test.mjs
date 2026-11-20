import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { inventoryAssets } from "../../scripts/assets/inventory.mjs";

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), "vizha-assets-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "public/assets"), { recursive: true });
  await mkdir(path.join(root, "design-assets"));
  return root;
}

test("asset inventory separates private sources, preserves URLs and changes immutable keys with content", async (t) => {
  const root = await fixture(t);
  const image = path.join(root, "public/assets/cover.webp");
  await writeFile(image, "first image");
  await writeFile(path.join(root, "public/assets/site.css"), "body {}");
  await writeFile(path.join(root, "public/assets/.secret"), "excluded");
  await writeFile(
    path.join(root, "design-assets/master.psd"),
    "private master",
  );
  const first = await inventoryAssets(root);
  assert.equal(first.summary.public.files, 1);
  assert.equal(first.summary.private.files, 1);
  assert.equal(first.excluded.length, 2);
  const publicFile = first.objects.find((o) => o.visibility === "public");
  const privateFile = first.objects.find((o) => o.visibility === "private");
  assert.equal(publicFile.originalURL, "/assets/cover.webp");
  assert.equal(privateFile.originalURL, undefined);
  assert.match(privateFile.key, /^sources\/[a-f0-9]{64}\/master\.psd$/);
  await writeFile(image, "second image");
  const second = await inventoryAssets(root);
  assert.notEqual(
    second.objects.find((o) => o.visibility === "public").key,
    publicFile.key,
  );
});

test("asset inventory rejects a symlink that could expose files outside the asset tree", async (t) => {
  const root = await fixture(t);
  await writeFile(path.join(root, "private.txt"), "must not upload");
  await symlink(
    path.join(root, "private.txt"),
    path.join(root, "public/assets/cover.png"),
  );
  await assert.rejects(inventoryAssets(root), /symlink requires review/);
});
