import initializeQR from "../studio/controller/studio-qr.js";
import qrcode from "../studio/vendor/qrcode-generator.cjs";

const qrServices = { qrcode };
initializeQR({}, qrServices);
export const isImportedTemplate = (product) => Boolean(product?.template);
const copy = (value) => JSON.parse(JSON.stringify(value));
function source(product) {
  const doc = product?.templateDocument;
  if (!doc?.layers || !Array.isArray(doc.pages))
    throw new Error(
      "This invitation template is unavailable. Please try again.",
    );
  return doc;
}
// A template can carry wording for more languages in `translations`, keyed
// by language and then by text-layer id. Each entry replaces that layer's
// wording and the type settings fitted to it; everything else (artwork,
// positions, colours) is shared with the template's own language.
const localizedNumbers = {
  size: [4, 600],
  weight: [100, 900],
  tracking: [-50, 50],
  leading: [0.5, 4],
  psdBaseline: [-4, 4],
  psdInset: [-2000, 2000],
  w: [1, 4000],
};
export function templateLanguages(doc) {
  if (!doc) return [];
  const own = doc.language || "ta";
  const extra = Object.keys(doc.translations || {}).filter(
    (language) => language !== own,
  );
  return [own, ...extra];
}
function applyTranslation(layer, values) {
  for (const key of ["text", "label", "font"])
    if (typeof values[key] === "string" && values[key].length <= 2000)
      layer[key] = values[key];
  for (const [key, [min, max]] of Object.entries(localizedNumbers))
    if (
      Number.isFinite(values[key]) &&
      values[key] >= min &&
      values[key] <= max
    )
      layer[key] = values[key];
}
/** A copy of the template in `language`; its own language when it has none. */
function localized(product, language) {
  const doc = copy(source(product));
  const translations = doc.translations;
  delete doc.translations;
  delete doc.addedFonts;
  if (!translations) return doc;
  if (
    typeof language === "string" &&
    language !== (doc.language || "ta") &&
    Object.hasOwn(translations, language)
  ) {
    const layers = translations[language]?.layers || {};
    for (const page of [doc, ...doc.pages])
      for (const layer of page.layers)
        if (layer.type === "text" && Object.hasOwn(layers, layer.id))
          applyTranslation(layer, layers[layer.id]);
    doc.language = language;
  }
  // The template carries every language's fonts, more than one document may
  // hold. Each page renders with its own font list, so give every page the
  // fonts its text uses, from any page of the template.
  const all = new Map();
  for (const page of [doc, ...doc.pages])
    for (const font of Array.isArray(page.fonts) ? page.fonts : [])
      if (!all.has(font.name)) all.set(font.name, font);
  for (const page of [doc, ...doc.pages]) {
    const used = new Set(page.layers.map((layer) => layer.font));
    page.fonts = [...all.values()].filter((font) => used.has(font.name));
  }
  return doc;
}
const pages = (product, language) => {
  const doc = language ? localized(product, language) : source(product);
  return [doc, ...doc.pages];
};
let measureContext;
function fitChangedText(layer, originalText) {
  if (layer.text === originalText || typeof document === "undefined") return;
  measureContext ||= document.createElement("canvas").getContext("2d");
  if (!measureContext) return;
  measureContext.font = `${layer.weight} ${layer.size}px "${layer.font}"`;
  const lines = layer.text.split(/\r?\n/);
  const width = Math.max(
    1,
    ...lines.map((line) => measureContext.measureText(line).width),
  );
  const scale = Math.min(
    1,
    layer.w / width,
    lines.length > 1
      ? layer.h / (layer.size * layer.leading * lines.length)
      : 1,
  );
  layer.size = Math.max(6, layer.size * scale);
}

export function importedContent(product, language) {
  const doc = localized(product, language);
  return {
    language: doc.language || "ta",
    people: [],
    detailLabels: {},
    templateValues: Object.fromEntries(
      [doc, ...doc.pages].flatMap((page) =>
        page.layers
          .filter((layer) => layer.type === "text" || layer.qr)
          .map((layer) => [layer.id, layer.qr ? layer.qr.value : layer.text]),
      ),
    ),
  };
}

export function importedFields(pageIndex, product, language) {
  return pages(product, language)
    [pageIndex].layers.filter((layer) => layer.type === "text" || layer.qr)
    .map((layer) => ({
      id: layer.id,
      label: layer.qr
        ? layer.id === "p2-layer-33"
          ? "Wedding Maps link"
          : "Reception Maps link"
        : layer.label,
      link: Boolean(layer.qr),
    }));
}

export function importedTextLayers(product, language) {
  return pages(product, language).flatMap((page) =>
    page.layers
      .filter((layer) => layer.type === "text")
      .map((layer) => ({ id: layer.id, label: layer.label, text: layer.text })),
  );
}

export function importedDocument(content = {}, product) {
  const doc = localized(product, content?.language);
  for (const page of [doc, ...doc.pages]) {
    for (const layer of page.layers) {
      const value = content.templateValues?.[layer.id];
      if (typeof value !== "string") continue;
      if (layer.type === "text") {
        const originalText = layer.text;
        layer.text = value.slice(0, 2000);
        fitChangedText(layer, originalText);
      }
      if (layer.qr && value !== layer.qr.value) {
        try {
          const result = qrServices.VizhaQR.generate({ ...layer.qr, value });
          layer.qr = result.config;
          layer.src = result.src;
        } catch {}
      }
    }
  }
  return doc;
}

export function importedLinkError(content, product) {
  try {
    for (const page of pages(product))
      for (const layer of page.layers)
        if (layer.qr)
          qrServices.VizhaQR.payload({
            ...layer.qr,
            kind: "link",
            value: content.templateValues?.[layer.id] ?? layer.qr.value,
          });
    return "";
  } catch {
    return "Enter a valid Maps link for each venue before saving.";
  }
}
