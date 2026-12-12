import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  TRANSLATION_FONTS,
  hardChecks,
  lineStatus,
  readingOrder,
  reviewLayers,
  translationFont,
} from "../../src/features/personalization/translation-review.js";

const layer = (id, text, extra = {}) => ({
  id,
  type: "text",
  label: id,
  text,
  font: "Template Serif",
  weight: 400,
  x: 0,
  y: 0,
  w: 300,
  h: 40,
  ...extra,
});
const doc = {
  language: "ta",
  layers: [
    layer("heading", "திருமண அழைப்பிதழ்", { y: 10, font: "Template Bold" }),
    layer("date", "14 பிப்ரவரி 2027", { y: 50 }),
    layer("monogram", "IP", { y: 5 }),
  ],
  pages: [{ layers: [layer("verse", "அகர முதல", { y: 0 })], pages: [] }],
};
const row = (id, source, text, extra = {}) => ({
  id,
  label: id,
  role: "other",
  method: "ai",
  source,
  text,
  backTranslation: "",
  verdict: "match",
  reason: "",
  flags: [],
  ...extra,
});
const rows = [
  row("heading", "திருமண அழைப்பிதழ்", "विवाह निमंत्रण"),
  row("date", "14 பிப்ரவரி 2027", "14 फ़रवरी 2027", {
    method: "fixed",
    verdict: "rule",
  }),
  row("monogram", "IP", "IP", { method: "keep", verdict: "rule" }),
  row("verse", "அகர முதல", null, {
    method: "verse",
    verdict: "verse",
    flags: ["Verse: type the approved verse for this language"],
  }),
];
const hindi = (overrides = {}) => ({
  heading: { text: "विवाह निमंत्रण", font: "Translation Hindi Display" },
  date: { text: "14 फ़रवरी 2027", font: "Translation Hindi Text" },
  monogram: { text: "IP", font: "Template Serif" },
  verse: { text: "अकर मुतल", font: "Translation Hindi Text" },
  ...overrides,
});

test("the pinned translation fonts are the files in the repository", () => {
  for (const faces of Object.values(TRANSLATION_FONTS))
    for (const face of Object.values(faces)) {
      const bytes = readFileSync(`public/assets/fonts/${face.file}.woff2`);
      assert.equal(bytes.length, face.bytes, face.file);
      assert.equal(
        createHash("sha256").update(bytes).digest("hex"),
        face.sha256,
        face.file,
      );
      assert.match(face.name, /^[a-zA-Z0-9 -]{1,60}$/);
    }
});

test("heavy source lines use the display face, others the text face", () => {
  assert.equal(
    translationFont("hi", { font: "Template Bold" }).name,
    "Translation Hindi Display",
  );
  assert.equal(
    translationFont("te", { font: "Serif", weight: 700 }).name,
    "Translation Telugu Display",
  );
  assert.equal(
    translationFont("en", { font: "Serif", weight: 400 }).name,
    "Translation English Text",
  );
});

test("reading order goes page by page, top to bottom", () => {
  assert.deepEqual(
    readingOrder(doc).map((l) => l.id),
    ["monogram", "heading", "date", "verse"],
  );
});

test("hard checks catch wrong script, changed numbers, line breaks, empty", () => {
  assert.deepEqual(hardChecks("14 பிப்ரவரி", "14 फ़रवरी", "hi"), []);
  assert.deepEqual(hardChecks("14", "15", "hi"), ["Numbers differ"]);
  assert.deepEqual(hardChecks("அ", "अ ப", "hi"), ["Contains Tamil letters"]);
  assert.deepEqual(hardChecks("a\nb", "क", "hi"), ["Line breaks differ"]);
  assert.deepEqual(hardChecks("அ", "  ", "hi"), ["Empty"]);
  // Latin lettering kept as uploaded may stay Latin in any language.
  assert.deepEqual(hardChecks("IP", "IP", "hi", "keep"), []);
  assert.deepEqual(hardChecks("Wedding", "Wedding", "hi"), [
    "Contains Latin letters",
  ]);
});

test("line status: AI flags block until the admin rewrites the line", () => {
  const flagged = row("x", "அ", "अ", { flags: ["Meaning differs: added"] });
  assert.equal(lineStatus(flagged, "अ", "hi").tone, "red");
  assert.equal(lineStatus(flagged, "आ", "hi").tone, "edited");
  // An edit never escapes the hard checks.
  assert.equal(lineStatus(flagged, "आ 5", "hi").tone, "red");
  assert.equal(
    lineStatus(row("x", "அ", "अ", { verdict: "minor" }), "अ", "hi").tone,
    "amber",
  );
  assert.equal(lineStatus(row("x", "அ", "अ"), "अ", "hi").tone, "green");
});

test("review accepts a complete, valid language", () => {
  const result = reviewLayers({
    doc,
    language: "hi",
    rows,
    layers: hindi({
      heading: {
        text: "विवाह निमंत्रण",
        font: "Translation Hindi Display",
        size: 31.123456,
        psdBaseline: 0.81,
        psdInset: -2,
      },
    }),
  });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.issues, []);
  assert.equal(result.layers.heading.size, 31.1235);
  // The translation face carries its own weight: no synthetic bold.
  assert.equal(result.layers.heading.weight, 400);
  assert.equal(result.layers.monogram.weight, undefined);
});

test("review refuses unknown lines, missing lines, foreign fonts, bad sizes", () => {
  const unknown = reviewLayers({
    doc,
    language: "hi",
    rows,
    layers: hindi({ extra: { text: "x", font: "Translation Hindi Text" } }),
  });
  assert.match(unknown.errors[0], /Unknown text line/);
  const missing = hindi();
  delete missing.date;
  assert.match(
    reviewLayers({ doc, language: "hi", rows, layers: missing }).errors[0],
    /has no wording/,
  );
  assert.match(
    reviewLayers({
      doc,
      language: "hi",
      rows,
      layers: hindi({ date: { text: "14 फ़रवरी 2027", font: "Comic Sans" } }),
    }).errors[0],
    /font that is not allowed/,
  );
  assert.match(
    reviewLayers({
      doc,
      language: "hi",
      rows,
      layers: hindi({
        date: {
          text: "14 फ़रवरी 2027",
          font: "Translation Hindi Text",
          size: 9000,
        },
      }),
    }).errors[0],
    /invalid text size/,
  );
});

test("review blocks approval while a line is wrong", () => {
  const untouchedVerse = reviewLayers({
    doc,
    language: "hi",
    rows,
    layers: hindi({
      verse: { text: "அகர முதல", font: "Translation Hindi Text" },
    }),
  });
  assert.deepEqual(untouchedVerse.errors, []);
  assert.match(untouchedVerse.issues[0], /^verse: Contains Tamil letters/);
  const wrongDate = reviewLayers({
    doc,
    language: "hi",
    rows,
    layers: hindi({
      date: { text: "15 फ़रवरी 2027", font: "Translation Hindi Text" },
    }),
  });
  assert.match(wrongDate.issues[0], /Numbers differ/);
});
