// Rules for reviewing a template's translations, shared by the admin review
// screen (to show each line's state) and the server (to refuse anything that
// breaks them, whatever the browser sent).
import { scriptReport } from "./template-translation.js";

/** Every site language, in the order the catalogue lists them. */
export const SITE_LANGUAGES = ["ta", "en", "hi", "kn", "te", "ml"];
export const LANGUAGE_LABELS = {
  ta: "Tamil",
  en: "English",
  hi: "Hindi",
  kn: "Kannada",
  te: "Telugu",
  ml: "Malayalam",
};

// Open-licensed faces already in the repository: a heavier one for display
// wording and a lighter one for body text. The checksums pin the exact files
// the server embeds in a published template.
const face = (name, file, sha256, bytes) => ({ name, file, sha256, bytes });
export const TRANSLATION_FONTS = {
  en: {
    display: face(
      "Translation English Display",
      "atelier-playfairdisplay-600-0",
      "9acf54d58472885faa4ecb49683273510dc8e71e93f914603968f8bb98dc1f98",
      45284,
    ),
    text: face(
      "Translation English Text",
      "atelier-playfairdisplay-400-0",
      "dd86264401ff4586b1e64638c4d5fb8a1d6ef4c4629276e64fed2f575111a866",
      42584,
    ),
  },
  hi: {
    display: face(
      "Translation Hindi Display",
      "wording-serif-devanagari-600-0",
      "dd16740df3a733bc08bda33a3f38f6b8c64b3a2a975e53b3e706670adc068276",
      71036,
    ),
    text: face(
      "Translation Hindi Text",
      "wording-serif-devanagari-400-0",
      "f6c3b66eee6f8174a24124222debcdcd93c0b9383e50d831e17233a9a268cf88",
      66332,
    ),
  },
  kn: {
    display: face(
      "Translation Kannada Display",
      "wording-serif-kannada-600-0",
      "6e7f2b4fac01915c9eaf2f644d635aefe8c64170302d82447e20a7a2d3cc2af3",
      53864,
    ),
    text: face(
      "Translation Kannada Text",
      "wording-serif-kannada-400-0",
      "5aa2b97dea900a325dc94ef0431e7b14d07ab2d99be60c31e90e085bd0b30456",
      49536,
    ),
  },
  te: {
    display: face(
      "Translation Telugu Display",
      "wording-serif-telugu-600-0",
      "c2df620e1e9c3f31a60e5c87b15088144dcca2bd34c941cd79d2c08aaa02c068",
      55420,
    ),
    text: face(
      "Translation Telugu Text",
      "wording-serif-telugu-400-0",
      "41864c22039be22f147e7aa4474461fc5ae75581e286fcb4c27edbf3fca24e46",
      50272,
    ),
  },
  ml: {
    display: face(
      "Translation Malayalam Display",
      "wording-serif-malayalam-600-0",
      "1e0a2ec782d65ef1832213480870faa50b28da97ac968e9c04770e22ae7cc88b",
      38188,
    ),
    text: face(
      "Translation Malayalam Text",
      "wording-serif-malayalam-400-0",
      "a4101a514223ed34ef6b64cc913a761f33d5bdcbfb38e7f00bb6e066e96d59ee",
      35612,
    ),
  },
};

/** The translation face for a source layer: display when it is heavy. */
export function translationFont(language, layer) {
  const heavy =
    /bold|semibold|black|heavy|display/i.test(layer?.font || "") ||
    Number(layer?.weight) >= 600;
  return TRANSLATION_FONTS[language]?.[heavy ? "display" : "text"] || null;
}

/** Text layers in reading order: page by page, top to bottom, left to right. */
export function readingOrder(doc) {
  return [doc, ...(doc.pages || [])].flatMap((page) =>
    page.layers
      .filter((layer) => layer.type === "text")
      .sort((a, b) => a.y - b.y || a.x - b.x),
  );
}

const digits = (text) => (String(text).match(/\d+/g) || []).join(",");

/**
 * Checks no translation may fail, edited or not: the right script, the same
 * numbers (dates, times, phone numbers), the same line breaks, not empty.
 * Lines kept as uploaded (Latin lettering) may stay in Latin letters.
 */
export function hardChecks(source, text, language, method) {
  const issues = [];
  const value = String(text ?? "");
  if (!value.trim()) return ["Empty"];
  const script = scriptReport(value, language);
  const foreign =
    method === "keep"
      ? script.foreign.filter((name) => name !== "Latin")
      : script.foreign;
  if (foreign.length) issues.push(`Contains ${foreign.join(", ")} letters`);
  if (digits(value) !== digits(source)) issues.push("Numbers differ");
  if (value.split("\n").length !== String(source).split("\n").length)
    issues.push("Line breaks differ");
  return issues;
}

/**
 * A line's review state.
 *  - red: must be fixed before the language can be approved
 *  - amber: the AI check found a small wording difference; read it
 *  - edited: changed by the admin (the AI check no longer applies)
 *  - green: a fixed rule, a kept line, or the AI check found the same meaning
 */
export function lineStatus(row, text, language) {
  const hard = hardChecks(row.source, text, language, row.method);
  const edited = text !== row.text;
  if (hard.length) return { tone: "red", issues: hard, edited };
  if (edited) return { tone: "edited", issues: [], edited };
  if (row.flags?.length) return { tone: "red", issues: row.flags, edited };
  if (row.verdict === "minor")
    return { tone: "amber", issues: row.reason ? [row.reason] : [], edited };
  return { tone: "green", issues: [], edited };
}

const TYPE_RANGES = {
  size: [4, 600],
  psdBaseline: [-4, 4],
  psdInset: [-2000, 2000],
};

/**
 * Validates the layers the admin saves for one language against the
 * template and the stored AI rows. Returns a cleaned copy; `errors` are
 * malformed input (always refused), `issues` are lines that block approval.
 */
export function reviewLayers({ doc, language, rows, layers }) {
  const errors = [];
  const issues = [];
  const sourceLayers = new Map(readingOrder(doc).map((l) => [l.id, l]));
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const clean = {};
  if (!layers || typeof layers !== "object" || Array.isArray(layers))
    return {
      layers: clean,
      errors: ["Translation layers are missing."],
      issues,
    };
  for (const id of Object.keys(layers))
    if (!sourceLayers.has(id) || !rowById.has(id))
      errors.push(`Unknown text line ${id}.`);
  for (const [id, layer] of sourceLayers) {
    const row = rowById.get(id);
    const value = Object.hasOwn(layers, id) ? layers[id] : null;
    if (!row) {
      errors.push(`${layer.label || id} was not translated.`);
      continue;
    }
    if (!value || typeof value.text !== "string" || value.text.length > 2000) {
      errors.push(`${row.label || id} has no wording.`);
      continue;
    }
    const font = translationFont(language, layer);
    const allowedFonts = new Set([font?.name, layer.font]);
    if (!allowedFonts.has(value.font)) {
      errors.push(`${row.label || id} uses a font that is not allowed.`);
      continue;
    }
    const entry = {
      text: value.text.replace(/\r\n?/g, "\n"),
      font: value.font,
    };
    if (value.font !== layer.font) entry.weight = 400;
    for (const [key, [min, max]] of Object.entries(TYPE_RANGES))
      if (value[key] !== undefined) {
        if (
          !Number.isFinite(value[key]) ||
          value[key] < min ||
          value[key] > max
        )
          errors.push(
            `${row.label || id} has an invalid text size or position.`,
          );
        else entry[key] = Math.round(value[key] * 10000) / 10000;
      }
    const status = lineStatus(row, entry.text, language);
    if (status.tone === "red")
      issues.push(`${row.label || id}: ${status.issues.join("; ")}`);
    clean[id] = entry;
  }
  return { layers: clean, errors, issues };
}
