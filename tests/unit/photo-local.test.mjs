import assert from "node:assert/strict";
import test from "node:test";
import {
  encodePhotoAsset,
  decodePhotoAsset,
} from "../../src/features/studio/photo-local.js";

test("photo originals round trip through plain IndexedDB bytes without losing content or MIME", async () => {
  const file = new File([new Uint8Array(900000).fill(42)], "original.png", {
    type: "image/png",
  });
  const stored = await encodePhotoAsset({
    id: "photo-test",
    name: file.name,
    file,
  });
  assert.equal(stored.file, undefined);
  assert(stored.fileBytes instanceof ArrayBuffer);
  const restored = decodePhotoAsset(structuredClone(stored), null);
  assert.equal(restored.name, file.name);
  assert.equal(restored.file.type, file.type);
  assert.deepEqual(await restored.file.arrayBuffer(), await file.arrayBuffer());
  assert.equal(
    decodePhotoAsset({ id: "legacy", name: file.name, file }, null).file,
    file,
  );
});

test("private cached originals are unavailable to guests and other accounts", async () => {
  const file = new Blob(["photo"], { type: "image/png" });
  const stored = await encodePhotoAsset({
    id: "photo-test",
    name: "original",
    file,
    owner: "account-a",
  });
  assert.equal(decodePhotoAsset(stored, null), null);
  assert.equal(decodePhotoAsset(stored, "account-b"), null);
  assert(decodePhotoAsset(stored, "account-a").file instanceof Blob);
  assert.equal(
    decodePhotoAsset(
      { ...stored, fileBytes: new ArrayBuffer(5242881) },
      "account-a",
    ),
    null,
  );
  assert.equal(
    decodePhotoAsset({ ...stored, mimeType: "image/svg+xml" }, "account-a"),
    null,
  );
});
