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

test("compact guest references require a known local original and cannot become arbitrary URLs", () => {
  const reference = {
    ...photo,
    src: null,
    localOriginal: true,
    originalAsset: "photo-0691af40-5247-4634-b3f7-3d36c8dffdd4",
  };
  assert.equal(readUploadGallery(JSON.stringify([reference]))[0].src, null);
  for (const patch of [
    { originalAsset: "https://untrusted.invalid" },
    { originalAsset: null },
    { localOriginal: false },
    { src: "javascript:alert(1)" },
  ])
    assert.deepEqual(
      readUploadGallery(JSON.stringify([{ ...reference, ...patch }])),
      [],
    );
});
