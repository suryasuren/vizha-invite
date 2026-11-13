import silkTemplate from "../../../public/assets/invitations/invitation-0001/template.json" with { type: "json" };
import initializeQR from "../studio/controller/studio-qr.js";
import qrcode from "../studio/vendor/qrcode-generator.cjs";

const qrServices = { qrcode };
initializeQR({}, qrServices);
export const isImportedTemplate = (product) =>
  product?.template === "invitation-0001";
const copy = (value) => JSON.parse(JSON.stringify(value));
const sourcePages = [silkTemplate, ...silkTemplate.pages];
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

export function importedContent() {
  return {
    people: [],
    detailLabels: {},
    templateValues: Object.fromEntries(
      sourcePages.flatMap((page) =>
        page.layers
          .filter((layer) => layer.type === "text" || layer.qr)
          .map((layer) => [layer.id, layer.qr ? layer.qr.value : layer.text]),
      ),
    ),
  };
}

export function importedFields(pageIndex) {
  return sourcePages[pageIndex].layers
    .filter((layer) => layer.type === "text" || layer.qr)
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

export function importedDocument(content = {}) {
  const doc = copy(silkTemplate);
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
        } catch {
          /* Keep the last template QR while a URL is being typed; saving validates it. */
        }
      }
    }
  }
  return doc;
}

export function importedLinkError(content) {
  try {
    for (const page of sourcePages)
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
