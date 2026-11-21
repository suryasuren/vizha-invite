import test from "node:test";
// next/image only validates remote hosts against next.config.ts outside tests;
// the application build supplies that configuration.
process.env.NODE_ENV = "test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  catalogueAsset,
  catalogueDocument,
  templateFontPath,
  readTemplateFont,
} from "../../src/server/catalogue-presentation.js";
import { responsiveImageProps } from "../../src/lib/responsive-image.js";
import { createDocumentModel } from "../../src/features/studio/controller/studio-document-model.js";
const font =
  "data:font/woff2;base64," + Buffer.from("unit-font-only").toString("base64");
test("presentation externalizes repeated fonts without changing saved revisions", async () => {
  const original = {
    version: 1,
    design: 7,
    language: "ta",
    width: 600,
    height: 900,
    layers: [],
    fonts: [{ name: "Tamil Test", src: font }],
    pages: [
      {
        version: 1,
        design: 7,
        width: 600,
        height: 900,
        layers: [],
        fonts: [{ name: "Tamil Test", src: font }],
      },
    ],
  };
  const before = JSON.stringify(original);
  const displayed = catalogueDocument(original, 7, "revision-1");
  assert.equal(JSON.stringify(original), before);
  assert.equal(displayed.fonts[0].src, displayed.pages[0].fonts[0].src);
  assert.match(
    displayed.fonts[0].src,
    /^\/assets\/template-fonts\/7\/revision-1\/[a-f0-9]{64}\.woff2$/,
  );
  assert.equal(createDocumentModel().validate(displayed).fonts.length, 1);
  const pool = {
    query: async (sql, params) => {
      assert.deepEqual(params, [7, "revision-1"]);
      return { rows: [{ document: original }] };
    },
  };
  assert.equal(
    (await readTemplateFont(displayed.fonts[0].src, pool)).toString(),
    "unit-font-only",
  );
  assert.equal(
    await readTemplateFont(
      displayed.fonts[0].src.replace(/[a-f0-9]{64}/, "0".repeat(64)),
      pool,
    ),
    null,
  );
  assert.equal(templateFontPath(7, "../../private", font), null);
});
test("R2 delivery maps only verified sources and retains original image export URLs", async () => {
  const mapping = JSON.parse(
    await readFile("src/server/catalogue-delivery.json", "utf8"),
  );
  const originals = Object.entries(mapping).filter(([src]) =>
    src.startsWith("https:"),
  );
  assert.ok(originals.length > 100);
  for (const [source, target] of originals) {
    assert.equal(catalogueAsset(source), target);
    assert.match(target, /^\/assets\/catalogue\/[a-f0-9]{64}\.(webp|woff2)$/);
  }
  assert.equal(
    catalogueAsset("https://untrusted.invalid/secret.webp"),
    "https://untrusted.invalid/secret.webp",
  );
  const image = originals.find(([, v]) => v.endsWith(".webp"))[1];
  const props = responsiveImageProps(image, 1800, 2700, "22px");
  // Hosted artwork is resized by the same-origin optimizer from the largest
  // prebuilt CDN variant; the source document keeps its original path.
  const optimized =
    /^\/_next\/image\/?\?url=https%3A%2F%2Fassets\.vizhainvites\.com%2Fcatalogue%2Fpreview-v1%2F[a-f0-9]{64}%2F1800\.webp&w=\d+&q=\d+$/;
  assert.match(props.src, optimized);
  assert.match(props.srcSet, /&w=64&q=\d+ 64w/);
  assert.equal(props.sizes, "22px");
  const tiny = responsiveImageProps(image, 2, 2700, "22px");
  assert.equal(tiny.src, image);
  const foreign = responsiveImageProps(
    "https://untrusted.invalid/secret.webp",
    600,
    900,
    "300px",
  );
  assert.equal(foreign.srcSet, undefined);
});
test("font URL validation rejects arbitrary network or traversal references", () => {
  const model = createDocumentModel();
  const doc = {
    version: 1,
    design: 1,
    layers: [],
    fonts: [
      { name: "X", src: "https://untrusted.invalid/x.woff2" },
      { name: "Y", src: "/assets/catalogue/../../secret.woff2" },
    ],
  };
  assert.equal(model.validate(doc).fonts.length, 0);
});
