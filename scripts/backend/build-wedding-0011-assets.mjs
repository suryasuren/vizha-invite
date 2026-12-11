// Operator-only: convert the approved Photoshop component export to the existing
// catalogue document contract. No application routes or customer data change.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { chromium } from "playwright";
import pixelmatch from "pixelmatch";
import { createDocumentModel } from "../../src/features/studio/controller/studio-document-model.js";

const root = resolve(process.argv[2] || "");
if (!root.endsWith("/VI-01-0011"))
  throw Error("Pass the VI-01-0011 artifact directory.");
const web = resolve(root, "web"),
  reports = resolve(root, "reports");
await mkdir(web, { recursive: true });
await mkdir(reports, { recursive: true });
const source = JSON.parse(
  (await readFile(resolve(root, "export/layers.json"), "utf8")).replace(
    /^\uFEFF/,
    "",
  ),
);
const mapping = JSON.parse(
  await readFile(resolve(root, "font-mapping.json"), "utf8"),
);
if (source.pages.length !== 1 || source.pages[0].layers.length !== 19)
  throw Error("Unexpected approved source structure.");
const fonts = await Promise.all(
  Object.values(mapping).map(async (f) => ({
    name: f.name,
    src:
      "data:font/woff2;base64," +
      (await readFile(resolve(web, f.file))).toString("base64"),
  })),
);
const layers = [];
for (const l of source.pages[0].layers) {
  const layer = {
    id: l.id,
    sourceKey: l.id,
    label: l.label,
    type: l.type,
    x: l.x,
    y: l.y,
    w: l.w,
    h: l.h,
    opacity: l.opacity,
    blend: l.blend,
    hidden: false,
    locked: false,
    rotation: 0,
  };
  if (l.type === "image") {
    const name = l.id + ".webp";
    await sharp(resolve(root, "export", l.src))
      .webp({ lossless: true, effort: 5 })
      .toFile(resolve(web, name));
    Object.assign(layer, {
      src: name,
      imageEditing: true,
      imageFit: "fill",
      sourceWidth: l.w,
      sourceHeight: l.h,
    });
  } else {
    if (!mapping[l.font]) throw Error("Missing font " + l.font);
    const align = l.align.endsWith(".LEFT") ? "left" : "center";
    Object.assign(layer, {
      text: l.text,
      font: mapping[l.font].name,
      size: l.size,
      weight: 400,
      color: l.color,
      align,
      leading: 1.35,
      tracking: (l.tracking * l.size) / 1000,
      psdBaseline: (l.baseline - l.y) / l.size,
      psdInset: l.anchor - l.x - (align === "center" ? l.w / 2 : 0),
    });
  }
  if (l.label.startsWith("Venue QR"))
    Object.assign(layer, {
      id: "p2-layer-33",
      sourceKey: "p2-layer-33",
      imageEditing: false,
      qr: {
        kind: "venue",
        value:
          "https://www.google.com/maps/search/?api=1&query=AVM+Rajeswari+Kalyana+Mandapam+Mylapore+Chennai",
        color: "#54363e",
        body: "square",
        frame: "square",
        ball: "square",
      },
    });
  layers.push(layer);
}
const doc = {
  version: 1,
  design: 11,
  language: "ta",
  name: "VI-01-0011",
  width: 1600,
  height: 2400,
  background: "#faf5eb",
  pageId: "invitation-0011-page-1",
  pageOrder: 0,
  pageName: "Wedding invitation",
  fonts,
  layers,
  pages: [],
};
if (
  layers.filter((l) => l.type === "text").length !== 12 ||
  layers.filter((l) => l.type === "image").length !== 7
)
  throw Error("Missing editable components.");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 1200 },
    deviceScaleFactor: 1,
  });
  const model = createDocumentModel();
  await page.setContent("<style>" + model.customFonts(doc) + "</style>");
  const loaded = await page.evaluate(async (fonts) => {
    await Promise.all(
      fonts.map((f) => document.fonts.load('40px "' + f.name + '"')),
    );
    await document.fonts.ready;
    return fonts.map((f) => ({
      name: f.name,
      loaded: document.fonts.check('40px "' + f.name + '"'),
    }));
  }, fonts);
  if (loaded.some((f) => !f.loaded))
    throw Error("A template font failed to load.");
  const fits = await page.evaluate((layers) => {
    const context = document.createElement("canvas").getContext("2d");
    return layers
      .filter((l) => l.type === "text")
      .map((l) => {
        context.font = `${l.size}px "${l.font}"`;
        context.textAlign = l.align;
        context.letterSpacing = l.tracking + "px";
        const m = context.measureText(l.text),
          inkWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
          inkHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        const factor = Math.min(l.w / inkWidth, l.h / inkHeight),
          size = l.size * factor;
        const margin = l.align === "center" ? (l.w - inkWidth * factor) / 2 : 0;
        return {
          id: l.id,
          size,
          psdBaseline:
            ((l.h - inkHeight * factor) / 2 +
              m.actualBoundingBoxAscent * factor) /
            size,
          psdInset:
            margin +
            m.actualBoundingBoxLeft * factor -
            (l.align === "center" ? l.w / 2 : 0),
          factor,
        };
      });
  }, layers);
  for (const fit of fits) {
    if (!Number.isFinite(fit.factor) || fit.factor < 0.65 || fit.factor > 1.4)
      throw Error("Font metric mismatch " + fit.id);
    const { factor, ...values } = fit;
    Object.assign(
      layers.find((l) => l.id === fit.id),
      values,
    );
  }
  const preview = structuredClone(doc);
  for (const l of preview.layers)
    if (l.type === "image")
      l.src =
        "data:image/webp;base64," +
        (await readFile(resolve(web, l.src))).toString("base64");
  const valid = model.validate(preview);
  if (!valid || valid.layers.length !== 19 || valid.fonts.length !== 3)
    throw Error("Editor rejected components or fonts.");
  await page.setContent(
    "<style>body{margin:0}.studio-card{position:relative;container-type:inline-size;width:800px;overflow:hidden}.studio-object{position:absolute}</style>" +
      model.markup(valid),
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  // SVG and Canvas can disagree slightly on font advance widths. Fit against
  // the actual renderer too, retaining the Photoshop component boxes.
  const svgMetrics = await page
    .locator(".studio-object svg text")
    .evaluateAll((nodes) =>
      nodes.map((n) => {
        const b = n.getBBox();
        return {
          id: n.closest("[data-layer]").dataset.layer,
          x: b.x,
          width: b.width,
        };
      }),
    );
  for (const metric of svgMetrics) {
    const l = layers.find((l) => l.id === metric.id),
      scale = Math.min(1, (l.w - 1) / metric.width);
    const anchor = (l.align === "center" ? l.w / 2 : 0) + l.psdInset;
    const nextX = anchor + (metric.x - anchor) * scale;
    const desiredX =
      l.align === "center" ? (l.w - metric.width * scale) / 2 : 0;
    l.size *= scale;
    l.psdInset += desiredX - nextX;
    Object.assign(
      preview.layers.find((v) => v.id === l.id),
      { size: l.size, psdInset: l.psdInset },
    );
  }
  await page.setContent(
    "<style>body{margin:0}.studio-card{position:relative;container-type:inline-size;width:800px;overflow:hidden}.studio-object{position:absolute}</style>" +
      model.markup(model.validate(preview)),
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  const overflow = await page
    .locator(".studio-object svg text")
    .evaluateAll((nodes) =>
      nodes
        .map((n) => ({
          text: n.textContent,
          x: n.getBBox().x,
          width: n.getBBox().width,
          limit: n.ownerSVGElement.viewBox.baseVal.width,
        }))
        .filter((v) => v.x < -4 || v.x + v.width > v.limit + 4),
    );
  if (overflow.length)
    throw Error("Text overflow: " + JSON.stringify(overflow));
  await page
    .locator(".studio-card")
    .screenshot({ path: resolve(reports, "web-preview.png") });
  const expected = await sharp(resolve(root, "export/cover.png"))
    .resize(800, 1200)
    .ensureAlpha()
    .raw()
    .toBuffer();
  const actual = await sharp(resolve(reports, "web-preview.png"))
    .ensureAlpha()
    .raw()
    .toBuffer();
  const ratio =
    pixelmatch(expected, actual, null, 800, 1200, { threshold: 0.15 }) /
    (800 * 1200);
  if (ratio > 0.075)
    throw Error("Rendered design differs from Photoshop: " + ratio);
  await writeFile(
    resolve(reports, "web-validation.json"),
    JSON.stringify(
      {
        layers: 19,
        liveText: 12,
        artwork: 7,
        fonts: loaded,
        fits,
        textOverflow: overflow,
        screenshotDifferenceRatio: ratio,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
await sharp(resolve(root, "export/cover.png"))
  .resize({ width: 1100 })
  .webp({ quality: 95, effort: 5 })
  .toFile(resolve(web, "cover.webp"));
await writeFile(resolve(web, "template.json"), JSON.stringify(doc));
console.log(
  JSON.stringify({
    ready: true,
    code: "VI-01-0011",
    layers: 19,
    liveText: 12,
    artwork: 7,
    fonts: 3,
  }),
);
