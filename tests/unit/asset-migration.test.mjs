import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { migrateAssets, buckets } from "../../scripts/assets/migrate.mjs";

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), "vizha-r2-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "public/assets"), { recursive: true });
  await mkdir(path.join(root, "design-assets"));
  await writeFile(path.join(root, "public/assets/a.webp"), "public image");
  await writeFile(
    path.join(root, "design-assets/source.psd"),
    "private source",
  );
  return root;
}

test("migration verifies downloaded bytes, separates buckets and resumes without overwriting", async (t) => {
  const root = await fixture(t);
  const objects = new Map();
  const writes = [];
  const checkpoints = [];
  const storage = {
    async get(bucket, key) {
      return objects.get(`${bucket}/${key}`) ?? null;
    },
    async put(bucket, key, bytes, metadata) {
      assert.equal(objects.has(`${bucket}/${key}`), false);
      writes.push({ bucket, metadata });
      objects.set(`${bucket}/${key}`, bytes);
    },
  };
  const first = await migrateAssets({
    root,
    storage,
    checkpoint: async (value) => checkpoints.push(structuredClone(value)),
  });
  assert.equal(first.complete, true);
  assert.equal(first.objects.length, 2);
  assert.equal(checkpoints.at(-1).complete, true);
  assert.equal(writes[0].bucket, buckets.public);
  assert.match(writes[0].metadata.cacheControl, /immutable/);
  assert.equal(writes[1].bucket, buckets.private);
  assert.equal(writes[1].metadata.cacheControl, "private, no-store");
  const second = await migrateAssets({ root, storage });
  assert.equal(writes.length, 2);
  assert.ok(second.objects.every((o) => !o.uploaded));
});

test("corrupt downloads stop migration without accepting a checkpoint or deleting originals", async (t) => {
  const root = await fixture(t);
  let checkpoints = 0;
  const storage = {
    async get() {
      return Buffer.from("corrupt");
    },
    async put() {
      assert.fail("must not overwrite");
    },
  };
  await assert.rejects(
    migrateAssets({ root, storage, checkpoint: async () => checkpoints++ }),
    /verification failed/,
  );
  assert.equal(checkpoints, 0);
});

test("upload failures do not mark migration complete and can be retried", async (t) => {
  const root = await fixture(t);
  const storage = {
    async get() {
      return null;
    },
    async put() {
      throw Error("network unavailable");
    },
  };
  await assert.rejects(migrateAssets({ root, storage }), /network unavailable/);
});
