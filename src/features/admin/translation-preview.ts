// Browser side of the translation review: the translation fonts, the
// documents each language renders as, fitting translated wording into the
// original text boxes (the same two passes as the Photoshop import) and the
// card image for each approved language.
import { createDocumentModel } from "../studio/controller/studio-document-model.js";
import { importedDocument } from "../personalization/imported-template.js";
import {
  TRANSLATION_FONTS,
  readingOrder,
} from "../personalization/translation-review.js";

export type Layer = {
  id: string;
  type: string;
  label?: string;
  text: string;
  font: string;
  weight: number;
  size: number;
  align?: string;
  tracking?: number;
  psdInset?: number;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type Doc = {
  language?: string;
  width: number;
  height: number;
  layers: Layer[];
  pages: Doc[];
  fonts?: { name: string; src: string }[];
  [key: string]: unknown;
};
export type TranslatedLayer = {
  text: string;
  font: string;
  weight?: number;
  size?: number;
  psdBaseline?: number;
  psdInset?: number;
};
export type Layers = Record<string, TranslatedLayer>;

const model = createDocumentModel();
export const PREVIEW_CSS =
  ".studio-card{position:relative;container-type:inline-size;isolation:isolate;width:100%;overflow:hidden}.studio-object{position:absolute;transform-origin:center;box-sizing:border-box}.studio-object>span{display:block;width:100%;height:100%;white-space:pre-wrap;overflow-wrap:break-word}.invitation-watermark{display:none}";

const fontCache = new Map<string, Promise<{ name: string; src: string }>>();
const dataURL = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
async function register(name: string, src: string) {
  const face = new FontFace(name, `url(${src})`);
  await face.load();
  document.fonts.add(face);
}
/** One language's two translation faces, loaded and as data URIs. */
export function translationFonts(language: string) {
  const faces = Object.values(
    TRANSLATION_FONTS[language as keyof typeof TRANSLATION_FONTS] || {},
  ) as { name: string; file: string }[];
  return Promise.all(
    faces.map((face) => {
      if (!fontCache.has(face.name))
        fontCache.set(
          face.name,
          fetch(`/assets/fonts/${face.file}.woff2`)
            .then((response) => {
              if (!response.ok) throw Error("Font unavailable");
              return response.blob();
            })
            .then(dataURL)
            .then(async (src) => {
              await register(face.name, src);
              return { name: face.name, src };
            })
            .catch((error) => {
              fontCache.delete(face.name);
              throw error;
            }),
        );
      return fontCache.get(face.name)!;
    }),
  );
}
const registered = new Set<string>();
/** The template's own fonts, so edited Latin lines measure correctly. */
export async function registerTemplateFonts(doc: Doc) {
  await Promise.all(
    [doc, ...doc.pages]
      .flatMap((page) => page.fonts || [])
      .filter((font) => !registered.has(font.name))
      .map(async (font) => {
        registered.add(font.name);
        await register(font.name, font.src).catch(() =>
          registered.delete(font.name),
        );
      }),
  );
}

/** The document one language renders as, with its working wording. */
export function languageDocument(
  base: Doc,
  language: string,
  layers: Layers | null,
  fonts: { name: string; src: string }[],
): Doc | null {
  const template = structuredClone(base);
  if (layers && language !== (base.language || "ta")) {
    template.translations = { [language]: { layers } };
    template.fonts = [...(template.fonts || []), ...fonts];
  }
  return model.validate(
    importedDocument({ language }, { templateDocument: template }),
  ) as Doc | null;
}
export const pageMarkup = (doc: Doc) =>
  [doc, ...doc.pages].map((page) => model.markup(page) as string);

function measureHost() {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText =
    "position:fixed;left:-20000px;top:0;width:700px;pointer-events:none;visibility:hidden";
  host.innerHTML = `<style>${PREVIEW_CSS}</style>`;
  document.body.append(host);
  return host;
}

/**
 * Fits the wording of `ids` into their original boxes and reports every
 * translated line that still overflows. Returns new layers; the input is
 * not changed.
 */
export async function fitLayers(
  base: Doc,
  language: string,
  input: Layers,
  ids: string[],
  fonts: { name: string; src: string }[],
) {
  const layers: Layers = structuredClone(input);
  const byId = new Map(readingOrder(base).map((l: Layer) => [l.id, l]));
  await document.fonts.ready;
  const context = document.createElement("canvas").getContext("2d")!;
  // Pass 1: scale each line so its ink fills the box like the original.
  for (const id of ids) {
    const source = byId.get(id) as Layer | undefined;
    const t = layers[id];
    if (!source || !t) continue;
    delete t.size;
    delete t.psdBaseline;
    delete t.psdInset;
    const l = { ...source, ...t };
    const weight = t.weight ?? source.weight;
    await document.fonts
      .load(`${weight} ${l.size}px "${l.font}"`, l.text)
      .catch(() => {});
    context.font = `${weight} ${l.size}px "${l.font}"`;
    context.textAlign = (l.align || "left") as CanvasTextAlign;
    context.letterSpacing = (l.tracking || 0) + "px";
    const lines = l.text.split("\n");
    if (lines.length > 1) {
      const width = Math.max(
        ...lines.map((line) => context.measureText(line).width),
      );
      if (width) t.size = l.size * Math.min(1, l.w / width);
      continue;
    }
    const m = context.measureText(l.text),
      inkWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
      inkHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    if (!inkWidth || !inkHeight) continue;
    const factor = Math.min(l.w / inkWidth, l.h / inkHeight, 1.6),
      size = l.size * factor;
    const margin =
      l.align === "center"
        ? (l.w - inkWidth * factor) / 2
        : l.align === "right"
          ? l.w - inkWidth * factor
          : 0;
    t.size = size;
    t.psdBaseline =
      ((l.h - inkHeight * factor) / 2 + m.actualBoundingBoxAscent * factor) /
      size;
    t.psdInset =
      margin +
      m.actualBoundingBoxLeft * factor -
      (l.align === "center" ? l.w / 2 : l.align === "right" ? l.w : 0);
  }
  // Pass 2: correct for SVG text layout so each line sits inside its box,
  // then find any translated line that still does not fit.
  const host = measureHost();
  const overflow = new Set<string>();
  const wanted = new Set(ids);
  try {
    for (const pass of ["correct", "check"]) {
      const doc = languageDocument(base, language, layers, fonts);
      if (!doc) throw Error("This language could not be rendered.");
      for (const markup of pageMarkup(doc)) {
        host.innerHTML = `<style>${PREVIEW_CSS}</style>${markup}`;
        await document.fonts.ready;
        for (const node of host.querySelectorAll<SVGTextElement>(
          ".studio-object svg text",
        )) {
          const id = node.closest<HTMLElement>("[data-layer]")?.dataset.layer;
          const t = id ? layers[id] : undefined;
          const l = id ? (byId.get(id) as Layer | undefined) : undefined;
          if (!id || !t || !l) continue;
          const box = node.getBBox();
          if (!box.width) continue;
          if (pass === "check") {
            const width = node.ownerSVGElement!.viewBox.baseVal.width;
            if (box.x < -4 || box.x + box.width > width + 4) overflow.add(id);
            continue;
          }
          if (!wanted.has(id) || t.size === undefined) continue;
          const size = t.size,
            inset = t.psdInset ?? l.psdInset ?? 0;
          const scale = Math.min(1, (l.w - 1) / box.width);
          const anchor =
            (l.align === "center" ? l.w / 2 : l.align === "right" ? l.w : 0) +
            inset;
          const nextX = anchor + (box.x - anchor) * scale;
          const desiredX =
            l.align === "center"
              ? (l.w - box.width * scale) / 2
              : l.align === "right"
                ? l.w - box.width * scale
                : 0;
          t.size = size * scale;
          t.psdInset = inset + desiredX - nextX;
        }
      }
    }
  } finally {
    host.remove();
  }
  return { layers, overflow };
}

// An image drawn from SVG cannot load anything itself: every picture the
// card uses (local artwork or public storage) is embedded as a data URL.
async function embedImages(markup: string) {
  const urls = new Set(
    [
      ...markup.matchAll(
        /(?:src="|url\((?:&quot;|['"])?)((?:\/assets\/|https:\/\/)(?:[^"'()&\s]|&amp;)+)/g,
      ),
    ].map((m) => m[1]),
  );
  let out = markup.replace(/\s(?:srcset|sizes)="[^"]*"/g, "");
  for (const url of urls) {
    const response = await fetch(url.replaceAll("&amp;", "&"), {
      credentials: url.startsWith("/") ? "same-origin" : "omit",
    });
    if (!response.ok) throw Error("Artwork unavailable");
    out = out.replaceAll(url, await dataURL(await response.blob()));
  }
  return out;
}
/** The first page of `doc` as a WebP card image for the catalogue. */
export async function cardImage(doc: Doc) {
  const width = Math.min(1080, Math.max(600, doc.width));
  const height = Math.round((width * doc.height) / doc.width);
  const page = { ...doc, pages: [] };
  const markup = await embedImages(model.markup(page) as string);
  const html = `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${width}px;height:${height}px"><style>${PREVIEW_CSS}</style>${markup}</div>`;
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const xhtml = new XMLSerializer().serializeToString(
    parsed.body.firstElementChild!,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${xhtml}</foreignObject></svg>`;
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  // Fonts inside an SVG image load asynchronously; give them a moment.
  await new Promise((resolve) => setTimeout(resolve, 300));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  for (const quality of [0.86, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality),
    );
    if (!blob || blob.type !== "image/webp")
      throw Error("This browser cannot create the card image.");
    if (blob.size <= 1400 * 1024) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      return {
        sha256: [...hash].map((b) => b.toString(16).padStart(2, "0")).join(""),
        base64: (await dataURL(blob)).split(",")[1],
        url: URL.createObjectURL(blob),
      };
    }
  }
  throw Error("The card image is too large.");
}
