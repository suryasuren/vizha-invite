import { product } from "../fixtures/imported-product.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import jsQR from "../../src/features/studio/vendor/jsQR.cjs";
import {
  importedContent,
  importedDocument,
  importedLinkError,
} from "../../src/features/personalization/imported-template.js";
import {
  textSnapshot,
  wording,
} from "../../src/features/personalization/storage.js";
import initializeDocument from "../../src/features/studio/controller/studio-document.js";

const services = {};
initializeDocument({}, services);
const core = services.VizhaStudio;

test("PSD conversion retains both pages, all layers, font baselines and fine rules", () => {
  const doc = core.validate(importedDocument({}, product));
  assert.equal(doc.layers.length, 23);
  assert.equal(doc.pages[0].layers.length, 55);
  assert.equal(doc.width, 1440);
  assert.equal(doc.height, 1920);
  const all = [...doc.layers, ...doc.pages[0].layers];
  assert.equal(all.filter((l) => l.type === "text").length, 30);
  assert.equal(all.filter((l) => l.type === "image").length, 48);
  assert.equal(all.find((l) => l.id === "p2-layer-54").w, 1);
  assert(
    all
      .filter((l) => l.type === "text")
      .every((l) => Number.isFinite(l.psdBaseline)),
  );
  assert.equal(all.find((l) => l.id === "p2-layer-33").blend, "multiply");
});

test("quick personalization survives saving and Studio conversion on both pages", () => {
  const sample = importedContent(product);
  sample.templateValues["p1-layer-14"] = "கார்த்திகேயன்";
  sample.templateValues["p2-layer-24"] = "புதிய திருமண மண்டபம்";
  sample.templateValues["not-a-layer"] = "ignored";
  const restored = wording(importedContent(product), textSnapshot(sample));
  assert.equal(restored.templateValues["not-a-layer"], undefined);
  const doc = core.validate(importedDocument(restored, product));
  assert.equal(
    doc.layers.find((l) => l.id === "p1-layer-14").text,
    "கார்த்திகேயன்",
  );
  assert.equal(
    doc.pages[0].layers.find((l) => l.id === "p2-layer-24").text,
    "புதிய திருமண மண்டபம்",
  );
  assert.equal(
    importedDocument({}, product).layers.find((l) => l.id === "p1-layer-14")
      .text,
    "அரவிந்தன்",
  );
});

test("imported text escapes markup and venue links reject unsafe schemes", () => {
  const content = importedContent(product);
  content.templateValues["p1-layer-14"] = '<img src=x onerror="alert(1)">';
  const html = core.markup(core.validate(importedDocument(content, product)));
  assert(!html.includes("<img src=x"));
  assert(html.includes("&lt;img"));
  content.templateValues["p2-layer-33"] = "javascript:alert(1)";
  assert(importedLinkError(content, product));
});

test("both exported QR codes decode to the confirmed venues", async () => {
  for (const layer of importedDocument({}, product).pages[0].layers.filter(
    (l) => l.qr,
  )) {
    const { data, info } = await sharp(
      "tests/fixtures/invitation-legacy/" + layer.src.split("/").pop(),
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const code = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    assert.equal(code?.data, layer.qr.value);
  }
});

test("changing a Maps link generates a new scannable QR while preserving its position", async () => {
  const content = importedContent(product);
  const url = "https://maps.google.com/?q=Erode";
  content.templateValues["p2-layer-33"] = url;
  assert.equal(importedLinkError(content, product), "");
  const qr = importedDocument(content, product).pages[0].layers.find(
    (l) => l.id === "p2-layer-33",
  );
  const svg = decodeURIComponent(qr.src.split(",")[1]);
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(
    jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data,
    url,
  );
  assert.equal(qr.x, 133);
  assert.equal(qr.y, 1559);
  assert.equal(qr.blend, "multiply");
});

test("responsive previews preserve original artwork sources for full-resolution exports", () => {
  const doc = core.validate(importedDocument({}, product));
  const before = structuredClone(doc);
  const preview = core.markup(doc);
  const thumbnail = core.markup(doc, false, { thumbnail: true });
  const exported = core.markup(doc);
  assert.doesNotMatch(preview, /srcset=|\/_next\/image/);
  assert.match(thumbnail, /sizes="22px"/);
  assert.match(thumbnail, /loading="lazy" fetchpriority="low"/);
  const thin = structuredClone(doc);
  thin.layers = [
    {
      ...thin.layers.find((layer) => layer.type === "image"),
      w: 1,
      h: 420,
      src: "/assets/thin-rule.webp",
    },
  ];
  const rule = core.markup(thin, false, { thumbnail: true });
  assert.match(rule, /src="\/assets\/thin-rule.webp"/);
  assert(!rule.includes("/_next/image"));
  assert.doesNotMatch(exported, /srcset=|\/_next\/image/);
  for (const layer of doc.layers.filter((layer) => layer.type === "image"))
    assert(exported.includes(`src="${layer.src}"`));
  assert.deepEqual(doc, before);
});

const font = (name) => ({
  name,
  src: "data:font/woff2;base64," + Buffer.from(name).toString("base64"),
});
const text = (id, value, fontName) => ({
  id,
  label: "Line " + id,
  type: "text",
  text: value,
  font: fontName,
  size: 40,
  weight: 400,
  color: "#5a2a22",
  align: "center",
  leading: 1.35,
  tracking: 0,
  x: 0,
  y: 0,
  w: 400,
  h: 60,
});
const translated = {
  template: "invitation-translated",
  templateDocument: {
    version: 1,
    design: 99,
    language: "ta",
    width: 800,
    height: 1100,
    background: "#ffffff",
    fonts: ["Tamil Title", "Shared Date", "Hindi Title", "Unused"].map(font),
    addedFonts: ["Hindi Title"],
    layers: [
      text("title", "திருமணம்", "Tamil Title"),
      text("day", "14", "Shared Date"),
    ],
    pages: [],
    translations: {
      hi: {
        layers: {
          title: {
            text: "विवाह",
            label: "शीर्षक",
            font: "Hindi Title",
            size: 52,
            w: 9e9,
          },
        },
      },
    },
  },
};

test("a translated template opens in the requested language with its own fonts", () => {
  const hindi = importedDocument({ language: "hi" }, translated);
  assert.equal(hindi.language, "hi");
  assert.equal(hindi.translations, undefined);
  assert.equal(hindi.addedFonts, undefined);
  const title = hindi.layers.find((l) => l.id === "title");
  assert.equal(title.text, "विवाह");
  assert.equal(title.font, "Hindi Title");
  assert.equal(title.size, 52);
  assert.equal(title.w, 400, "out-of-range numbers are ignored");
  assert.equal(hindi.layers.find((l) => l.id === "day").text, "14");
  assert.deepEqual(
    hindi.fonts.map((f) => f.name),
    ["Shared Date", "Hindi Title"],
  );
  assert(core.validate(hindi).layers.length === 2);

  const tamil = importedDocument({}, translated);
  assert.equal(tamil.language, "ta");
  assert.equal(tamil.layers[0].text, "திருமணம்");
  assert.deepEqual(
    tamil.fonts.map((f) => f.name),
    ["Tamil Title", "Shared Date"],
  );
  for (const language of ["kn", "__proto__", "constructor", 7])
    assert.equal(importedDocument({ language }, translated).language, "ta");
  assert.equal(translated.templateDocument.layers[0].text, "திருமணம்");
});

test("translated wording and its language survive the saved snapshot", () => {
  const sample = importedContent(translated, "hi");
  assert.equal(sample.language, "hi");
  assert.equal(sample.templateValues.title, "विवाह");
  const saved = textSnapshot(
    wording(sample, { templateValues: { title: "शुभ विवाह" } }),
  );
  assert.equal(saved.language, "hi");
  const doc = importedDocument(saved, translated);
  assert.equal(doc.layers[0].text, "शुभ विवाह");
  assert.equal(doc.layers[0].font, "Hindi Title");
  assert.equal(importedContent(translated, "te").language, "ta");
});

test("every page of a translated template gets the fonts its text uses", () => {
  const twoPages = structuredClone(translated);
  twoPages.templateDocument.pages = [
    {
      pageId: "inside",
      width: 800,
      height: 1100,
      background: "#ffffff",
      fonts: [font("Tamil Title")],
      layers: [text("inside-title", "திருமணம்", "Tamil Title")],
    },
  ];
  twoPages.templateDocument.translations.hi.layers["inside-title"] = {
    text: "विवाह",
    font: "Hindi Title",
  };
  const hindi = importedDocument({ language: "hi" }, twoPages);
  assert.deepEqual(
    hindi.pages[0].fonts.map((f) => f.name),
    ["Hindi Title"],
  );
  const tamil = importedDocument({}, twoPages);
  assert.deepEqual(
    tamil.pages[0].fonts.map((f) => f.name),
    ["Tamil Title"],
  );
});
