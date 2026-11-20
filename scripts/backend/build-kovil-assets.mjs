import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { chromium } from "playwright";
import { createDocumentModel } from "../../src/features/studio/controller/studio-document-model.js";
const [sourcePath, webPath] = process.argv.slice(2);
if (!sourcePath || !webPath) throw Error("Pass export and web directories.");
const data = JSON.parse(
  (await readFile(resolve(sourcePath, "layers.json"), "utf8")).replace(
    /^\uFEFF/,
    "",
  ),
);
if (data.pages.length !== 2) throw Error("Expected two artboards.");
await mkdir(webPath, { recursive: true });
const mapping = {
  "NotoSerifTamil-Regular": ["Kovil Tamil", "wedding-tamil-400.woff2"],
  "NotoSerifTamil-SemiBold": [
    "Kovil Tamil Semibold",
    "wedding-tamil-600.woff2",
  ],
  Baskerville: ["Kovil Latin", "wedding-latin.woff2"],
};
const fonts = await Promise.all(
  Object.values(mapping).map(async ([name, file]) => ({
    name,
    src:
      "data:font/woff2;base64," +
      (await readFile(resolve(webPath, file))).toString("base64"),
  })),
);
const pages = [];
for (const [i, page] of data.pages.entries()) {
  const layers = [];
  for (const l of page.layers) {
    const base = {
      id: l.id,
      sourceKey: l.id,
      label: l.label,
      type: l.type,
      x: l.x,
      y: l.y,
      w: l.w,
      h: l.h,
      opacity: l.opacity,
      hidden: false,
      locked: false,
      rotation: 0,
      blend: l.blend || "normal",
    };
    if (l.type === "image") {
      const src = l.id + ".webp";
      await sharp(resolve(sourcePath, l.src))
        .webp({ lossless: true, effort: 5 })
        .toFile(resolve(webPath, src));
      layers.push({
        ...base,
        src,
        imageEditing: true,
        imageFit: "fill",
        sourceWidth: l.w,
        sourceHeight: l.h,
      });
    } else {
      if (!mapping[l.font]) throw Error("Unknown source font " + l.font);
      layers.push({
        ...base,
        text: l.text,
        font: mapping[l.font][0],
        weight: 400,
        size: l.size,
        color: l.color,
        align: "center",
        leading: 1.35,
        tracking: (l.tracking * l.size) / 1000,
        psdBaseline: (l.baseline - l.y) / l.size,
        psdInset: l.anchor - l.x - l.w / 2,
      });
    }
  }
  pages.push({
    version: 1,
    design: 3,
    language: "ta",
    width: page.width,
    height: page.height,
    background: "#fbf7ef",
    name: "Kovil & Kulam",
    pageId: `invitation-0003-page-${i + 1}`,
    pageOrder: i,
    pageName: i === 0 ? "Wedding announcement" : "Ceremony & venue",
    fonts,
    layers,
    pages: [],
  });
}
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
  const model = createDocumentModel();
  await p.setContent("<style>" + model.customFonts(pages[0]) + "</style>");
  await p.evaluate(async (fonts) => {
    await Promise.all(
      fonts.map((f) => document.fonts.load('40px "' + f.name + '"')),
    );
    await document.fonts.ready;
  }, fonts);
  for (const [i, doc] of pages.entries()) {
    const fit = await p.evaluate((layers) => {
      const c = document.createElement("canvas").getContext("2d");
      return layers
        .filter((l) => l.type === "text" && l.font === "Kovil Latin")
        .map((l) => {
          c.font = l.size + 'px "' + l.font + '"';
          c.letterSpacing = l.tracking + "px";
          c.textAlign = "center";
          const m = c.measureText(l.text),
            ink = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
          const factor = Math.min(l.w / m.width, l.h / ink);
          const size = l.size * factor;
          return {
            id: l.id,
            size,
            psdBaseline:
              ((l.h - ink * factor) / 2 + m.actualBoundingBoxAscent * factor) /
              size,
          };
        });
    }, doc.layers);
    fit.forEach((f) =>
      Object.assign(
        doc.layers.find((l) => l.id === f.id),
        f,
      ),
    );
    const copy = structuredClone(doc);
    for (const l of copy.layers)
      if (l.type === "image")
        l.src =
          "data:image/webp;base64," +
          (await readFile(resolve(webPath, l.src))).toString("base64");
    const valid = model.validate(copy);
    if (valid.layers.length !== doc.layers.length || valid.fonts.length !== 3)
      throw Error("Editor rejected a component or font");
    await p.setContent(
      "<style>body{margin:0}.studio-card{position:relative;container-type:inline-size;width:900px}.studio-object{position:absolute}</style>" +
        model.markup(valid),
    );
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
    });
    await p
      .locator(".studio-card")
      .screenshot({
        path: resolve(webPath, `../reports/web-page-${i + 1}.jpg`),
        type: "jpeg",
        quality: 90,
      });
    const overflow = await p
      .locator(".studio-object svg text")
      .evaluateAll((ns) =>
        ns
          .map((n) => ({
            text: n.textContent,
            x: n.getBBox().x,
            width: n.getBBox().width,
            limit: n.ownerSVGElement.viewBox.baseVal.width,
          }))
          .filter((v) => v.x < -15 || v.x + v.width > v.limit + 15),
      );
    if (overflow.length)
      throw Error("Text overflow: " + JSON.stringify(overflow));
  }
} finally {
  await browser.close();
}
const doc = { ...pages[0], pages: [pages[1]] };
const all = pages.flatMap((p) => p.layers);
if (all.filter((l) => l.type === "text").length !== 36 || all.length !== 84)
  throw Error("Expected 36 text / 84 total layers");
for (const name of ["cover", "details"])
  await sharp(resolve(sourcePath, name + ".png"))
    .resize({ width: 900 })
    .webp({ quality: 95, effort: 5 })
    .toFile(resolve(webPath, name + ".webp"));
await writeFile(resolve(webPath, "template.json"), JSON.stringify(doc));
console.log(
  JSON.stringify({
    pages: pages.map((p) => ({ name: p.pageName, layers: p.layers.length })),
    text: 36,
    artwork: 48,
  }),
);
