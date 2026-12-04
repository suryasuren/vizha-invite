import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writePsdBuffer } from "ag-psd";
import { convertPSD } from "../../src/server/admin/convert-psd.mjs";
function source(font = "NotoSerifTamil-Regular") {
  const pixels = {
    width: 200,
    height: 300,
    data: new Uint8ClampedArray(200 * 300 * 4).fill(255),
  };
  return {
    width: 200,
    height: 300,
    imageData: pixels,
    children: [
      {
        name: "Artwork",
        top: 0,
        left: 0,
        bottom: 300,
        right: 200,
        imageData: pixels,
      },
      {
        name: "Editable wording",
        left: 10,
        top: 20,
        right: 190,
        bottom: 50,
        text: {
          text: "Welcome",
          transform: [1, 0, 0, 1, 10, 40],
          shapeType: "point",
          style: {
            font: { name: font },
            fontSize: 20,
            fillColor: { r: 30, g: 30, b: 30 },
          },
          paragraphStyle: { justification: "left" },
        },
        imageData: {
          width: 180,
          height: 30,
          data: new Uint8ClampedArray(180 * 30 * 4),
        },
      },
    ],
  };
}
test("PSD conversion retains live text and independent artwork with hashed WebP assets", async () => {
  const root = await mkdtemp(join(tmpdir(), "psd-test-"));
  try {
    const result = await convertPSD(writePsdBuffer(source()), root);
    assert.equal(result.document.layers.length, 2);
    assert.equal(result.document.layers[1].type, "text");
    assert.equal(result.document.layers[1].text, "Welcome");
    assert.equal(result.document.layers[0].type, "image");
    assert.match(result.cover, /^[a-f0-9]{64}$/);
    assert.equal(result.fonts[0].name, "Noto Serif Tamil");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("unsupported fonts and flattened PSDs fail with actionable errors", async () => {
  const root = await mkdtemp(join(tmpdir(), "psd-test-"));
  try {
    await assert.rejects(
      convertPSD(writePsdBuffer(source("Unregistered-Font")), root),
      /not registered/,
    );
    const flat = source();
    flat.children = flat.children.slice(0, 1);
    await assert.rejects(
      convertPSD(writePsdBuffer(flat), root),
      /no editable text/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
