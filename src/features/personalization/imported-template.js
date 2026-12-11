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
const pages = (product) => {
  const doc = source(product);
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

export function importedContent(product) {
  return {
    people: [],
    detailLabels: {},
    templateValues: Object.fromEntries(
      pages(product).flatMap((page) =>
        page.layers
          .filter((layer) => layer.type === "text" || layer.qr)
          .map((layer) => [layer.id, layer.qr ? layer.qr.value : layer.text]),
      ),
    ),
  };
}

export function importedFields(pageIndex, product) {
  return pages(product)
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

export function importedTextLayers(product) {
  return pages(product).flatMap((page) =>
    page.layers
      .filter((layer) => layer.type === "text")
      .map((layer) => ({ id: layer.id, label: layer.label, text: layer.text })),
  );
}

export function importedDocument(content = {}, product) {
  const doc = copy(source(product));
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
