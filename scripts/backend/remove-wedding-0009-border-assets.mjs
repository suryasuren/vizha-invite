import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import sharp from "sharp";
import pixelmatch from "pixelmatch";
import { chromium } from "playwright";
import { createDocumentModel } from "../../src/features/studio/controller/studio-document-model.js";
const root = resolve("../output/photoshop/VI-01-0009"),
  backup = resolve(root, "remove-brown-border");
const original = JSON.parse(
  await readFile(resolve(backup, "template.json"), "utf8"),
);
const doc = structuredClone(original),
  removed = doc.layers.filter((l) => l.label.startsWith("Outer wine edge"));
assert.equal(removed.length, 4);
assert.equal(doc.design, 9);
doc.layers = doc.layers.filter((l) => !l.label.startsWith("Outer wine edge"));
assert.equal(doc.layers.length, 26);
assert.equal(doc.layers.filter((l) => l.type === "text").length, 12);
const model = createDocumentModel(),
  browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 850, height: 1250 },
  });
  for (const [name, source] of [
    ["before", original],
    ["after", doc],
  ]) {
    const preview = structuredClone(source);
    for (const l of preview.layers)
      if (l.type === "image")
        l.src =
          "data:image/webp;base64," +
          (await readFile(resolve(root, "web", l.src))).toString("base64");
    await page.setContent(
      "<style>body{margin:0}.studio-card{position:relative;container-type:inline-size;width:800px;overflow:hidden}.studio-object{position:absolute}</style>" +
        model.markup(model.validate(preview)),
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
    });
    await page
      .locator(".studio-card")
      .screenshot({ path: resolve(backup, name + ".png") });
  }
} finally {
  await browser.close();
}
const before = await sharp(resolve(backup, "before.png"))
    .ensureAlpha()
    .raw()
    .toBuffer(),
  after = await sharp(resolve(backup, "after.png"))
    .ensureAlpha()
    .raw()
    .toBuffer();
let changed = 0,
  interiorChanged = 0;
for (let y = 0; y < 1200; y++)
  for (let x = 0; x < 800; x++) {
    const k = (y * 800 + x) * 4;
    if (!before.subarray(k, k + 4).equals(after.subarray(k, k + 4))) {
      changed++;
      if (x >= 7 && x < 793 && y >= 7 && y < 1193) interiorChanged++;
    }
  }
assert(changed > 0);
assert.equal(interiorChanged, 0);
const proof = await sharp(resolve(root, "export/cover.png"))
  .resize(800, 1200)
  .ensureAlpha()
  .raw()
  .toBuffer();
const ratio =
  pixelmatch(proof, after, null, 800, 1200, { threshold: 0.15 }) / 960000;
assert(ratio < 0.075);
await sharp(resolve(root, "export/cover.png"))
  .resize({ width: 1100 })
  .webp({ quality: 95, effort: 5 })
  .toFile(resolve(root, "web/cover.webp"));
await sharp(resolve(root, "export/cover.png"))
  .resize(800, 1200)
  .png()
  .toFile(resolve(root, "preview.png"));
await writeFile(resolve(root, "web/template.json"), JSON.stringify(doc));
const report = {
  code: "VI-01-0009",
  removed: removed.map((l) => l.label),
  components: 26,
  liveText: 12,
  changedPixels: changed,
  interiorChangedPixels: interiorChanged,
  photoshopDifferenceRatio: ratio,
};
await writeFile(
  resolve(backup, "validation.json"),
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report));
