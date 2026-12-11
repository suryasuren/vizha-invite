import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import { randomUUID } from "node:crypto";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import {
  startPhoto,
  photoStatus,
  putPhotoChunk,
  completePhoto,
  readPhotoChunk,
  removePhoto,
  cleanupPhotos,
  listPhotos,
  photoChunkBytes,
  labelPhoto,
} from "../../src/server/uploads/photos";
import { sha256 } from "../../src/server/uploads/storage";

const config = backendConfig();
if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  new URL(config.databaseURL).hostname !== "127.0.0.1" ||
  new URL(config.databaseURL).pathname !== "/" + testDatabaseName()
)
  throw Error("Isolated local test database required");
const pool = createPool(config);
after(() => pool.end());
async function fixture(t: TestContext) {
  const owner = randomUUID(),
    other = randomUUID();
  for (const id of [owner, other])
    await pool.query(
      'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
      [id, "Photo fixture", `${id}@example.invalid`],
    );
  t.after(async () => {
    await pool.query(
      "DELETE FROM customer_photo_uploads WHERE user_id=ANY($1::text[])",
      [[owner, other]],
    );
    await pool.query("DELETE FROM users WHERE id=ANY($1::text[])", [
      [owner, other],
    ]);
  });
  const objects = new Map<string, Buffer>();
  const storage = {
    async put(key: string, value: Buffer) {
      if (objects.has(key))
        assert.equal(sha256(objects.get(key)!), sha256(value));
      objects.set(key, Buffer.from(value));
    },
    async read(key: string, maximum: number) {
      assert(objects.has(key));
      const bytes = objects.get(key)!;
      assert(bytes.length <= maximum);
      return Buffer.from(bytes);
    },
    async remove(id: string) {
      for (const key of objects.keys())
        if (key.startsWith(`photos/${id}/`)) objects.delete(key);
    },
    close() {},
  };
  const bytes = Buffer.alloc(photoChunkBytes + 731, 42);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  const input = {
    bytes: bytes.length,
    sha256: sha256(bytes),
    mimeType: "image/png",
    name: "Private photo.png",
  };
  const part = (number: number) => {
    const body = bytes.subarray(
      number * photoChunkBytes,
      (number + 1) * photoChunkBytes,
    );
    return { base64: body.toString("base64"), sha256: sha256(body) };
  };
  return { owner, other, bytes, input, part, storage, objects };
}

test("private photos deduplicate concurrent starts, resume chunks and enforce ownership through completion", async (t) => {
  const f = await fixture(t);
  const starts = await Promise.all(
    Array.from({ length: 4 }, () => startPhoto(pool, f.owner, f.input)),
  );
  const id = starts[0].upload.id;
  await assert.rejects(photoStatus(pool, f.owner, "-".repeat(36)), {
    status: 404,
  });
  assert(starts.every((value) => value.upload.id === id));
  await assert.rejects(photoStatus(pool, f.other, id), { status: 404 });
  await assert.rejects(
    putPhotoChunk(pool, f.storage, f.other, id, 0, f.part(0)),
    { status: 404 },
  );
  await assert.rejects(completePhoto(pool, f.storage, f.other, id), {
    status: 404,
  });
  assert.equal((await removePhoto(pool, f.storage, f.other, id)).ok, true);
  await assert.rejects(completePhoto(pool, f.storage, f.owner, id), {
    status: 409,
  });
  await putPhotoChunk(pool, f.storage, f.owner, id, 0, f.part(0));
  await putPhotoChunk(pool, f.storage, f.owner, id, 0, f.part(0));
  assert.deepEqual((await photoStatus(pool, f.owner, id)).upload.parts, [0]);
  const changed = Buffer.alloc(photoChunkBytes, 43);
  await assert.rejects(
    putPhotoChunk(pool, f.storage, f.owner, id, 0, {
      base64: changed.toString("base64"),
      sha256: sha256(changed),
    }),
    { status: 409 },
  );
  await assert.rejects(readPhotoChunk(pool, f.storage, f.owner, id, 0), {
    status: 404,
  });
  await putPhotoChunk(pool, f.storage, f.owner, id, 1, f.part(1));
  const complete = await Promise.all([
    completePhoto(pool, f.storage, f.owner, id),
    completePhoto(pool, f.storage, f.owner, id),
  ]);
  assert(complete.every((value) => value.upload.state === "complete"));
  assert.equal(
    (await readPhotoChunk(pool, f.storage, f.owner, id, 1)).base64,
    f.part(1).base64,
  );
  await assert.rejects(readPhotoChunk(pool, f.storage, f.other, id, 0), {
    status: 404,
  });
  await labelPhoto(pool, f.owner, id, {
    name: "Wedding photo",
    collection: "Family",
  });
  assert.equal(
    (await listPhotos(pool, f.owner)).uploads[0].collection,
    "Family",
  );
  await removePhoto(pool, f.storage, f.owner, id);
  assert.equal(f.objects.size, 0);
  await assert.rejects(photoStatus(pool, f.owner, id), { status: 404 });
});

test("tampered bytes, malformed base64, oversized chunks and invalid indexes never complete a photo", async (t) => {
  const f = await fixture(t);
  const { upload } = await startPhoto(pool, f.owner, f.input);
  for (const [number, input] of [
    [0, { ...f.part(0), sha256: "0".repeat(64) }],
    [0, { ...f.part(0), base64: "bad==" }],
    [1, f.part(0)],
    [-1, f.part(0)],
    [2, f.part(0)],
  ] as const)
    await assert.rejects(
      putPhotoChunk(pool, f.storage, f.owner, upload.id, number, input),
      { status: 400 },
    );
  assert.equal(f.objects.size, 0);
  await putPhotoChunk(pool, f.storage, f.owner, upload.id, 0, f.part(0));
  await putPhotoChunk(pool, f.storage, f.owner, upload.id, 1, f.part(1));
  f.objects.get(`photos/${upload.id}/parts/1`)![0] ^= 1;
  await assert.rejects(
    completePhoto(pool, f.storage, f.owner, upload.id),
    /integrity/,
  );
  assert.equal(
    (await photoStatus(pool, f.owner, upload.id)).upload.state,
    "pending",
  );
});

test("account quota survives concurrent creation and incomplete expiry cannot remove a completed photo", async (t) => {
  const f = await fixture(t);
  const attempts = await Promise.allSettled(
    Array.from({ length: 13 }, (_, index) =>
      startPhoto(pool, f.owner, {
        ...f.input,
        sha256: sha256(Buffer.from(String(index))),
      }),
    ),
  );
  assert.equal(
    attempts.filter((result) => result.status === "fulfilled").length,
    12,
  );
  assert.equal((await listPhotos(pool, f.owner)).uploads.length, 12);
  await pool.query(
    "UPDATE customer_photo_uploads SET expires_at=now()-interval '1 hour' WHERE user_id=$1",
    [f.owner],
  );
  assert.equal(await cleanupPhotos(pool, f.storage), 12);
  const { upload } = await startPhoto(pool, f.owner, f.input);
  await putPhotoChunk(pool, f.storage, f.owner, upload.id, 0, f.part(0));
  await putPhotoChunk(pool, f.storage, f.owner, upload.id, 1, f.part(1));
  await completePhoto(pool, f.storage, f.owner, upload.id);
  await pool.query(
    "UPDATE customer_photo_uploads SET expires_at=now()-interval '1 hour' WHERE id=$1",
    [upload.id],
  );
  await removePhoto(pool, f.storage, f.owner, upload.id, true);
  assert.equal(
    (await photoStatus(pool, f.owner, upload.id)).upload.state,
    "complete",
  );
});

test("failed object removal hides the photo and retains cleanup state for a later retry", async (t) => {
  const f = await fixture(t);
  const { upload } = await startPhoto(pool, f.owner, f.input);
  await putPhotoChunk(pool, f.storage, f.owner, upload.id, 0, f.part(0));
  const remove = f.storage.remove;
  f.storage.remove = async () => {
    throw Error("Storage unavailable");
  };
  await assert.rejects(
    removePhoto(pool, f.storage, f.owner, upload.id),
    /unavailable/,
  );
  await assert.rejects(photoStatus(pool, f.owner, upload.id), { status: 404 });
  assert.equal((await listPhotos(pool, f.owner)).uploads.length, 0);
  f.storage.remove = remove;
  assert.equal(await cleanupPhotos(pool, f.storage), 1);
  assert.equal(f.objects.size, 0);
});
