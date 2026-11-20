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
