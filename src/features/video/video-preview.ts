import {
  readResponseBytes,
  decodeResponseText,
} from "@/lib/browser/response-body.js";
import { wording, type Placement, type VideoLanguage } from "./video-words";

type Title = Placement & {
  font: string;
  size: number;
  minSize: number;
  maxWidth: number;
  tracking: number;
  x: number;
  y: number;
  align: "left" | "center" | "right";
  motion: string;
  color: string;
  drift: number;
  stroke?: number;
};
export type VideoFontStyle = string;
export const videoLanguageFont: Record<VideoLanguage, string | undefined> = {
  en: undefined,
  ta: "Vizha UI Tamil",
  hi: "Vizha UI Devanagari",
  te: "Vizha UI Telugu",
  kn: "Vizha UI Kannada",
  ml: "Vizha UI Malayalam",
};
export type ScriptFontStyle = {
  id: string;
  title: string;
  description: string;
  family: string;
  weight: number;
};
const serifFamily: Record<Exclude<VideoLanguage, "en">, string> = {
  ta: "Noto Serif Tamil",
  hi: "Noto Serif Devanagari",
  te: "Noto Serif Telugu",
  kn: "Noto Serif Kannada",
  ml: "Noto Serif Malayalam",
};
const sansFamily: Record<Exclude<VideoLanguage, "en">, string> = {
  ta: "Noto Sans Tamil",
  hi: "Noto Sans Devanagari",
  te: "Noto Sans Telugu",
  kn: "Noto Sans Kannada",
  ml: "Noto Sans Malayalam",
};
export function scriptFontStyles(language: VideoLanguage): ScriptFontStyle[] {
  if (language === "en") return [];
  const serif = serifFamily[language];
  const sans = sansFamily[language];
  return [
    {
      id: "script-serif",
      title: "Classic serif",
      description: "Traditional letterforms",
      family: serif,
      weight: 400,
    },
    {
      id: "script-serif-refined",
      title: "Refined serif",
      description: "Elegant and balanced",
      family: serif,
      weight: 600,
    },
    {
      id: "script-serif-bold",
      title: "Bold serif",
      description: "A stronger presence",
      family: serif,
      weight: 700,
    },
    language === "ta"
      ? {
          id: "script-catamaran",
          title: "Tamil display",
          description: "Distinct Tamil lettering",
          family: "Catamaran",
          weight: 400,
        }
      : {
          id: "script-sans",
          title: "Modern sans",
          description: "Clean and simple",
          family: sans,
          weight: 400,
        },
  ];
}
export function selectedScriptFontStyle(
  language: VideoLanguage,
  style: VideoFontStyle,
) {
  return scriptFontStyles(language).find((choice) => choice.id === style);
}
export type EditorField = {
  id: string;
  label: string;
  group: string;
  type: string;
  value: string;
  required: boolean;
};
type Layout = {
  form?: { fields: EditorField[]; fps: number; frames: number; price: number };
  layers: Title[];
  sources: { data: string }[];
  fonts: { id: string; weight: number; source: number }[];
  surface?: { start: number; matrices: number[][] };
  titles: Record<
    string,
    { origin: number; shadow: number[]; reverse: boolean; reveal?: number[] }
  >;
};

export async function loadLayout(
  url: string,
  signal: AbortSignal,
  onLayoutRead?: () => void,
) {
  const response = await fetch(url, { signal, cache: "no-store" });
  if (response.status !== 200) throw Error("No live preview");
  // Signal that the layout request has reached the server before consuming the
  // packed font and lettering payload. These assets can be large on mobile.
  onLayoutRead?.();
  const data = JSON.parse(
    decodeResponseText(
      await readResponseBytes(response, 11 * 1024 ** 2, signal),
    ),
  ) as Layout;
  signal.throwIfAborted();
  const prefix = "Vizha" + crypto.randomUUID().replaceAll("-", "");
  const faces = await Promise.all(
    data.sources.map(({ data }, index) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      return new FontFace(prefix + index, bytes, { weight: "1 1000" }).load();
    }),
  );
  signal.throwIfAborted();
  const fonts = new Map(
    data.fonts.map((f) => [
      f.id,
      { family: faces[f.source].family, weight: f.weight },
    ]),
  );
  faces.forEach((face) => document.fonts.add(face));
  return {
    form: data.form,
    layers: data.layers,
    surface: data.surface,
    titles: data.titles,
    fonts,
    dispose: () => faces.forEach((face) => document.fonts.delete(face)),
  };
}
export type LiveLayout = Awaited<ReturnType<typeof loadLayout>>;

const smooth = (t: number) => t * t * (3 - 2 * t);
function fit(
  ctx: CanvasRenderingContext2D,
  layout: LiveLayout,
  row: Title,
  text: string,
  style: VideoFontStyle = "template",
  language: VideoLanguage = "en",
) {
  const original = layout.fonts.get(row.font)!;
  const scriptStyle = selectedScriptFontStyle(language, style);
  const selected =
    style === "template"
      ? original
      : scriptStyle
        ? { family: scriptStyle.family, weight: scriptStyle.weight }
        : (layout.fonts.get(style.slice("font:".length)) ?? original);
  const fallback = videoLanguageFont[language];
  const font = fallback
    ? { ...selected, family: `${selected.family}, "${fallback}"` }
    : selected;
  ctx.letterSpacing = row.tracking + "px";
  function measure(size: number) {
    ctx.font = font.weight + " " + size + "px " + font.family;
    const m = ctx.measureText(text);
    const width = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
    const x =
      m.actualBoundingBoxLeft -
      width * { left: 0, center: 0.5, right: 1 }[row.align];
    return {
      font: ctx.font,
      x,
      y: (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
      width: Math.max(width + (row.stroke ?? 0), m.width - row.tracking),
    };
  }
  let hi = row.size,
    lo = row.minSize;
  let metrics = measure(hi);
  if (metrics.width > row.maxWidth) {
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (measure(mid).width > row.maxWidth) hi = mid - 1;
      else lo = mid;
    }
    metrics = measure(lo);
  }
  return metrics;
}

// Check repeated names and dates against every scene, including offscreen ones.
export function createFitCheck(
  layout: LiveLayout,
  style: VideoFontStyle = "template",
  language: VideoLanguage = "en",
) {
  const ctx = document.createElement("canvas").getContext("2d");
  // Keep at most one measurement per placement. Only remeasure changed lines.
  const cache = new Map<string, { text: string; overflow: boolean }>();
  return (fields: Record<string, string>) => {
    const ids = new Set<string>();
    if (!ctx) return ids;
    for (const row of layout.layers) {
      const text = wording(row, fields, {}, language);
      let result = cache.get(row.id);
      if (result?.text !== text) {
        result = {
          text,
          overflow:
            !!text &&
            fit(ctx, layout, row, text, style, language).width > row.maxWidth,
        };
        cache.set(row.id, result);
      }
      if (result.overflow) {
        ids.add(row.field);
        if (row.timeField && fields[row.timeField]) ids.add(row.timeField);
      }
    }
    return ids;
  };
}

// Draw at the proxy's native resolution. Measure each visible title once per edit.
export function compositor(
  ctx: CanvasRenderingContext2D,
  layout: LiveLayout,
  fields: Record<string, string>,
  overrides: Record<string, string>,
  style: VideoFontStyle = "template",
  language: VideoLanguage = "en",
) {
  const cache = new Map<string, ReturnType<typeof fit>>();
  const lines = layout.layers.map((row) => ({
    row,
    text: wording(row, fields, overrides, language),
  }));
  return (frame: number) => {
    ctx.clearRect(0, 0, 540, 960);
    let overflow = false;
    for (const { row: r, text } of lines) {
      if (!text || frame < r.start || frame >= r.end) continue;
      ctx.save();
      ctx.scale(0.5, 0.5);
      const metrics =
        cache.get(r.id) ?? fit(ctx, layout, r, text, style, language);
      cache.set(r.id, metrics);
      ctx.font = metrics.font;
      ctx.letterSpacing = r.tracking + "px";
      ctx.fillStyle = r.color;
      if (metrics.width > r.maxWidth) overflow = true;
      if (r.motion === "engrave") {
        const track = layout.surface!;
        const [a, b, x, c, d, y] = track.matrices[frame - track.start];
        ctx.transform(a, c, b, d, x, y);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "#361804bc";
        ctx.shadowOffsetY = 1;
        ctx.fillText(text, r.x, r.y);
      } else {
        const fx = Object.hasOwn(layout.titles, r.id)
          ? layout.titles[r.id]
          : undefined;
        const entering = frame < r.hold;
        const amount = smooth(
          entering
            ? (frame - r.start) / (r.hold - r.start)
            : frame > r.release
              ? (r.end - frame) / (r.end - r.release)
              : 1,
        );
        const origin = fx?.origin ?? r.start;
        const duration = r.end - origin;
        const scale =
          1 +
          r.drift *
            (Math.min(
              1,
              (frame - origin) / (fx ? Math.min(142, duration) : duration),
            ) -
              0.5);
        const offset = frame - r.start;
        const depth = 1 - amount;
        ctx.globalAlpha = amount;
        if (fx) {
          ctx.shadowColor = "rgba(27,9,6," + fx.shadow[offset] + ")";
          ctx.shadowBlur = 2.4;
          ctx.shadowOffsetY = 1;
          if (entering && fx.reveal && frame < r.hold) {
            ctx.beginPath();
            ctx.rect(0, 0, Math.max(0, fx.reveal[offset] + 90), 1920);
            ctx.clip();
          }
        }
        const dy =
          r.motion === "rise"
            ? 24
            : r.motion === "focus"
              ? entering
                ? 5
                : -4
              : fx
                ? fx.reverse
                  ? -24
                  : 24
                : 0;
        ctx.translate(r.x, r.y + dy * depth);
        ctx.scale(scale, scale);
        if (depth && (r.motion === "focus" || fx))
          ctx.filter = "blur(" + depth * 3 + "px)";
        if (r.stroke) {
          ctx.strokeStyle = r.color;
          ctx.lineWidth = r.stroke;
          ctx.strokeText(text, metrics.x, metrics.y);
        }
        ctx.fillText(text, metrics.x, metrics.y);
      }
      ctx.restore();
    }
    return overflow;
  };
}
