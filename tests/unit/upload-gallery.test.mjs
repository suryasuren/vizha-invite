import assert from "node:assert/strict";
import test from "node:test";
import { readUploadGallery } from "../../src/features/studio/upload-gallery.js";

const photo = {
  src: "data:image/png;base64,AA==",
  name: "Our celebration",
  w: 100,
  h: 100,
};
test("restored photos reject attribute injection, SVG and malformed metadata before rendering", () => {
  for (const patch of [
    { src: 'data:image/png;base64,AA==" onerror="alert(1)' },
    { src: "data:image/svg+xml;base64,AA==" },
    { src: "https://foreign.invalid/photo.png" },
    { name: {} },
    { collection: [] },
    { w: 1e10 },
    { h: "100" },
  ])
    assert.deepEqual(
      readUploadGallery(JSON.stringify([{ ...photo, ...patch }])),
      [],
    );
  for (const raw of [null, "{", "{}", "x".repeat(1500001)])
    assert.deepEqual(readUploadGallery(raw), []);
});
test("gallery restoration keeps supported photos and bounds persisted metadata and entries", () => {
  const photos = readUploadGallery(
    JSON.stringify(
      Array.from({ length: 20 }, () => ({
        ...photo,
        unrelated: "discard",
        originalAsset: "untrusted-key",
      })),
    ),
  );
  assert.equal(photos.length, 12);
  assert.deepEqual(photos[0], {
    ...photo,
    collection: "",
    originalAsset: null,
  });
});
