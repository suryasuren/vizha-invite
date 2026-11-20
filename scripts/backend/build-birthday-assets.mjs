// Build VI-01-0002 from the visible Photoshop component export. No flattened
// invitation is used in the editor: the cover is only a catalogue thumbnail.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { chromium } from "playwright";
import { createDocumentModel } from "../../src/features/studio/controller/studio-document-model.js";

const [exportPath, outputPath] = process.argv.slice(2);
if (!exportPath || !outputPath)
  throw Error("Pass the Photoshop export and web output directories.");
await mkdir(outputPath, { recursive: true });
const source = JSON.parse(
  await readFile(resolve(exportPath, "layers.json"), "utf8"),
);
if (source.pages.length !== 1) throw Error("Expected one birthday page.");
const page = source.pages[0];
const fontMap = {
  "Arima-Bold": ["Birthday Display Bold", "Arima-Bold.woff2"],
  "Arima-SemiBold": ["Birthday Display", "Arima-SemiBold.woff2"],
  "SamaTamil-Medium": ["Birthday Tamil", "HindMadurai-Medium.woff2"],
};
const fonts = await Promise.all(
  Object.values(fontMap).map(async ([name, file]) => ({
    name,
    src:
      "data:font/woff2;base64," +
      (await readFile(resolve(outputPath, file))).toString("base64"),
  })),
);
const layers = [];
for (const l of page.layers) {
  const common = {
    id: l.id,
    label: l.label,
    x: l.x,
    y: l.y,
    w: l.w,
    h: l.h,
    opacity: l.opacity,
    hidden: false,
    locked: false,
    rotation: 0,
  };
  if (l.type === "image") {
    const src = l.id + ".webp";
    await sharp(resolve(exportPath, l.src))
      .webp({ lossless: true, effort: 5 })
      .toFile(resolve(outputPath, src));
    layers.push({
      ...common,
      type: "image",
      src,
      imageEditing: true,
      imageFit: "fill",
      sourceWidth: l.w,
      sourceHeight: l.h,
    });
  } else {
    if (!fontMap[l.font]) throw Error("Unmapped font " + l.font);
    layers.push({
      ...common,
      type: "text",
      text: l.text,
      font: fontMap[l.font][0],
      size: l.size,
      weight: 400,
      color: l.color,
      align: "center",
      leading: 1.35,
      tracking: (l.tracking * l.size) / 1000,
      psdBaseline: (l.baseline - l.y) / l.size,
      psdInset: l.anchor - l.x - l.w / 2,
    });
  }
}
const doc = {
  version: 1,
  design: 2,
  language: "ta",
  width: page.width,
  height: page.height,
  background: "#fff7e9",
  name: "Little Lotus Birthday",
  pageId: "invitation-0002-page-1",
  pageOrder: 0,
  pageName: "Birthday",
  fonts,
  layers,
  pages: [],
};
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const proof = await browser.newPage({
    viewport: { width: 1100, height: 1500 },
    deviceScaleFactor: 1,
  });
  await proof.setContent(
    "<style>" +
      fonts
        .map((f) => `@font-face{font-family:"${f.name}";src:url("${f.src}");}`)
        .join("") +
      "</style>",
  );
  await proof.evaluate(async (fonts) => {
    await Promise.all(
      fonts.map((f) => document.fonts.load('40px "' + f.name + '"')),
    );
    await document.fonts.ready;
  }, fonts);
  // Substitute the openly licensed body face for the desktop-only system font.
  // Match the original ink bounds, preserving the original centered layout.
  const fitted = await proof.evaluate((layers) => {
    const ctx = document.createElement("canvas").getContext("2d");
    return layers
      .filter((l) => l.type === "text")
      .map((l) => {
        ctx.font = l.size + 'px "' + l.font + '"';
        ctx.textAlign = "center";
        const m = ctx.measureText(l.text),
          inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        const scale =
            l.font === "Birthday Tamil"
              ? Math.min(l.w / m.width, l.h / inkH)
              : Math.min(1, l.w / m.width),
          size = l.size * scale;
        if (l.font !== "Birthday Tamil")
          return {
            id: l.id,
            size,
            psdBaseline: (l.size * l.psdBaseline) / size,
          };
        const top = (l.h - inkH * scale) / 2;
        return {
          id: l.id,
          size,
          psdBaseline: (top + m.actualBoundingBoxAscent * scale) / size,
        };
      });
  }, layers);
  fitted.forEach((f) =>
    Object.assign(
      layers.find((l) => l.id === f.id),
      f,
    ),
  );
  const preview = structuredClone(doc);
  for (const l of preview.layers)
    if (l.type === "image")
      l.src =
        "data:image/webp;base64," +
        (await readFile(resolve(outputPath, l.src))).toString("base64");
  const model = createDocumentModel(),
    validated = model.validate(preview);
  if (
    validated.layers.length !== doc.layers.length ||
    validated.fonts.length !== fonts.length
  )
    throw Error("Editor validation discarded content.");
  await proof.setContent(
    "<style>body{margin:0}.studio-card{position:relative;container-type:inline-size;width:1008px}.studio-object{position:absolute}</style>" +
      model.markup(validated),
  );
  await proof.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  await proof
    .locator(".studio-card")
    .screenshot({ path: resolve(outputPath, "../web-proof.png") });
  const overflow = await proof
    .locator(".studio-object svg text")
    .evaluateAll((nodes) =>
      nodes
        .map((n) => ({
          text: n.textContent,
          box: { x: n.getBBox().x, width: n.getBBox().width },
          view: { width: n.ownerSVGElement.viewBox.baseVal.width },
        }))
        .filter(
          (v) => v.box.x < -12 || v.box.x + v.box.width > v.view.width + 12,
        ),
    );
  if (overflow.length)
    throw Error("Text exceeds original width: " + JSON.stringify(overflow));
} finally {
  await browser.close();
}
await sharp(resolve(exportPath, "cover.png"))
  .resize({ width: 1008 })
  .webp({ quality: 94, effort: 5 })
  .toFile(resolve(outputPath, "cover.webp"));
await writeFile(resolve(outputPath, "template.json"), JSON.stringify(doc));
console.log(
  JSON.stringify({
    layers: layers.length,
    text: layers.filter((l) => l.type === "text").length,
    artwork: layers.filter((l) => l.type === "image").length,
    fonts: fonts.length,
  }),
);
