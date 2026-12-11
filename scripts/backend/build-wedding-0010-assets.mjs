// Operator-only conversion of the approved layered Photoshop design.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { chromium } from "playwright";
import pixelmatch from "pixelmatch";
import { createDocumentModel } from "../../src/features/studio/controller/studio-document-model.js";
const root = resolve(process.argv[2] || "");
if (!root.endsWith("/VI-01-0010"))
  throw Error("Pass VI-01-0010 artifact directory");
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
if (source.pages.length !== 2)
  throw Error("Expected approved two-page invitation");
const fonts = await Promise.all(
  Object.values(mapping).map(async (f) => ({
    name: f.name,
    src:
      "data:font/woff2;base64," +
      (await readFile(resolve(web, f.file))).toString("base64"),
  })),
);
const pages = [];
for (const [i, p] of source.pages.entries()) {
  const layers = [];
  for (const l of p.layers) {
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
      blend: "normal",
      hidden: false,
      locked: false,
      rotation: 0,
    };
    if (l.type === "image") {
      const { data, info } = await sharp(resolve(root, "export", l.src))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      if (info.width !== 1600 || info.height !== 2400)
        throw Error(
          "Unexpected component canvas " +
            l.id +
            " " +
            info.width +
            "x" +
            info.height,
        );
      let left = 1600,
        top = 2400,
        right = -1,
        bottom = -1;
      for (let y = 0; y < 2400; y++)
        for (let x = 0; x < 1600; x++)
          if (data[(y * 1600 + x) * 4 + 3]) {
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
          }
      if (right < left) throw Error("Empty visible component " + l.id);
      const width = right - left + 1,
        height = bottom - top + 1,
        name = l.id + ".webp";
      await sharp(resolve(root, "export", l.src))
        .extract({ left, top, width, height })
        .webp({ lossless: true, effort: 5 })
        .toFile(resolve(web, name));
      Object.assign(layer, {
        x: left,
        y: top,
        w: width,
        h: height,
        opacity: 1,
        src: name,
        imageEditing: true,
        imageFit: "fill",
        sourceWidth: width,
        sourceHeight: height,
      });
      if (l.label.startsWith("Location QR"))
        Object.assign(layer, {
          id: "p2-layer-33",
          sourceKey: "p2-layer-33",
          imageEditing: false,
          qr: {
            kind: "venue",
            value: "https://maps.app.goo.gl/oaoo31gSStk6qk4a8",
            color: "#743e4c",
            body: "square",
            frame: "square",
            ball: "square",
          },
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
    layers.push(layer);
  }
  pages.push({
    version: 1,
    design: 10,
    language: "ta",
    name: "VI-01-0010",
    width: 1600,
    height: 2400,
    background: p.background,
    pageId: "invitation-0010-page-" + (i + 1),
    pageOrder: i,
    pageName: p.name,
    fonts,
    layers,
    pages: [],
  });
  await sharp(resolve(root, "export", "p" + (i + 1) + "-cover.png"))
    .resize(800, 1200)
    .png()
    .toFile(resolve(root, "previews", "VI-01-0010-page-" + (i + 1) + ".png"));
}
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  model = createDocumentModel(),
  checks = [];
const css =
  "<style>body{margin:0}.studio-card{position:relative;container-type:inline-size;width:800px;overflow:hidden}.studio-object{position:absolute}</style>";
try {
  for (const [i, doc] of pages.entries()) {
    const page = await browser.newPage({
      viewport: { width: 1000, height: 1300 },
      deviceScaleFactor: 1,
    });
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
      throw Error("Template font failed to load");
    const fits = await page.evaluate((layers) => {
      const ctx = document.createElement("canvas").getContext("2d");
      return layers
        .filter((l) => l.type === "text")
        .map((l) => {
          ctx.font = `${l.size}px "${l.font}"`;
          ctx.textAlign = l.align;
          ctx.letterSpacing = l.tracking + "px";
          const m = ctx.measureText(l.text),
            iw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
            ih = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
            factor = Math.min(l.w / iw, l.h / ih),
            size = l.size * factor,
            margin = l.align === "center" ? (l.w - iw * factor) / 2 : 0;
          return {
            id: l.id,
            size,
            psdBaseline:
              ((l.h - ih * factor) / 2 + m.actualBoundingBoxAscent * factor) /
              size,
            psdInset:
              margin +
              m.actualBoundingBoxLeft * factor -
              (l.align === "center" ? l.w / 2 : 0),
            factor,
          };
        });
    }, doc.layers);
    for (const fit of fits) {
      if (!Number.isFinite(fit.factor) || fit.factor < 0.65 || fit.factor > 1.4)
        throw Error("Font metric mismatch " + fit.id);
      const { factor, ...values } = fit;
      Object.assign(
        doc.layers.find((l) => l.id === fit.id),
        values,
      );
    }
    const preview = structuredClone(doc);
    for (const l of preview.layers)
      if (l.type === "image")
        l.src =
          "data:image/webp;base64," +
          (await readFile(resolve(web, l.src))).toString("base64");
    let valid = model.validate(preview);
    if (
      !valid ||
      valid.layers.length !== doc.layers.length ||
      valid.fonts.length !== 7
    )
      throw Error("Model rejected components/fonts");
    async function render() {
      await page.setContent(css + model.markup(model.validate(preview)));
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => i.decode()));
      });
    }
    await render();
    const svg = await page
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
    for (const metric of svg) {
      const l = doc.layers.find((l) => l.id === metric.id),
        scale = Math.min(1, (l.w - 1) / metric.width),
        anchor = (l.align === "center" ? l.w / 2 : 0) + l.psdInset,
        nextX = anchor + (metric.x - anchor) * scale,
        desiredX = l.align === "center" ? (l.w - metric.width * scale) / 2 : 0;
      l.size *= scale;
      l.psdInset += desiredX - nextX;
      Object.assign(
        preview.layers.find((v) => v.id === l.id),
        { size: l.size, psdInset: l.psdInset },
      );
    }
    await render();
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
      throw Error("Text overflow " + JSON.stringify(overflow));
    const proof = resolve(reports, "web-page-" + (i + 1) + ".png");
    await page.locator(".studio-card").screenshot({ path: proof });
    const expected = await sharp(
        resolve(root, "export", "p" + (i + 1) + "-cover.png"),
      )
        .resize(800, 1200)
        .ensureAlpha()
        .raw()
        .toBuffer(),
      actual = await sharp(proof).ensureAlpha().raw().toBuffer();
    const ratio =
      pixelmatch(expected, actual, null, 800, 1200, { threshold: 0.15 }) /
      (800 * 1200);
    if (ratio > 0.075)
      throw Error("Page " + (i + 1) + " differs from Photoshop: " + ratio);
    checks.push({
      page: i + 1,
      layers: doc.layers.length,
      text: doc.layers.filter((l) => l.type === "text").length,
      fonts: loaded,
      fits,
      overflow,
      screenshotDifferenceRatio: ratio,
    });
    await page.close();
  }
} finally {
  await browser.close();
}
await sharp(resolve(root, "export/p1-cover.png"))
  .resize({ width: 1100 })
  .webp({ quality: 95, effort: 5 })
  .toFile(resolve(web, "cover.webp"));
await sharp(resolve(root, "export/p2-cover.png"))
  .resize({ width: 1100 })
  .webp({ quality: 95, effort: 5 })
  .toFile(resolve(web, "details.webp"));
const doc = { ...pages[0], pages: [pages[1]] };
await writeFile(resolve(web, "template.json"), JSON.stringify(doc));
const result = {
  ready: true,
  code: "VI-01-0010",
  pages: 2,
  layers: pages.reduce((n, p) => n + p.layers.length, 0),
  liveText: pages.reduce(
    (n, p) => n + p.layers.filter((l) => l.type === "text").length,
    0,
  ),
  fonts: 7,
  checks,
};
await writeFile(
  resolve(reports, "web-validation.json"),
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result));
