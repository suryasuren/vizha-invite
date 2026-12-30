// Match scripts/video/renderer.py. The worker still validates and renders the proof.
export type Placement = {
  id: string;
  field: string;
  timeField?: string;
  format:
    | "plain"
    | "initial"
    | "clock"
    | "cityTime"
    | "weekday"
    | "longDate"
    | "fullDate"
    | "upperDate";
  prefix?: string;
  suffix?: string;
  start: number;
  hold: number;
  release: number;
  end: number;
};

export type VideoLanguage = "en" | "ta" | "hi" | "te" | "kn" | "ml";
const locales: Record<VideoLanguage, string> = {
  en: "en-IN",
  ta: "ta-IN",
  hi: "hi-IN",
  te: "te-IN",
  kn: "kn-IN",
  ml: "ml-IN",
};
const clean = (v: string) => v.trim().normalize("NFC");

function clock(value: string, language: VideoLanguage) {
  if (!value) return "";
  return new Intl.DateTimeFormat(locales[language], {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date("2000-01-01T" + value + ":00Z"));
}

export function wording(
  layer: Placement,
  fields: Record<string, string>,
  overrides: Record<string, string>,
  language: VideoLanguage = "en",
) {
  if (Object.hasOwn(overrides, layer.id)) return clean(overrides[layer.id]);
  const fmt = layer.format;
  let text = clean(fields[layer.field] ?? "");
  if (fmt === "cityTime")
    text = [text, clock(fields[layer.timeField!] ?? "", language)]
      .filter(Boolean)
      .join("   ·   ");
  else if (fmt === "clock") text = clock(text, language);
  else if (fmt === "initial")
    text =
      new Intl.Segmenter(locales[language], { granularity: "grapheme" })
        .segment(text)
        .containing(0)?.segment ?? "";
  else if (text && fmt !== "plain") {
    const date = new Date(text + "T00:00:00Z");
    if (!Number.isFinite(date.getTime())) return "";
    const day = new Intl.DateTimeFormat(locales[language], {
      weekday: "long",
      timeZone: "UTC",
    }).format(date);
    const full = new Intl.DateTimeFormat(locales[language], {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
    text = {
      weekday: day,
      longDate: full,
      fullDate: day + ", " + full,
      upperDate: full.toLocaleUpperCase(locales[language]),
    }[fmt];
  }
  return text ? clean((layer.prefix ?? "") + text + (layer.suffix ?? "")) : "";
}

export type Target = { field: string } | { layer: string };
export function editFrame(
  layers: Placement[],
  target: Target,
  overrides: Record<string, string>,
  frame: number,
) {
  const matches = layers.filter((l) =>
    "layer" in target
      ? l.id === target.layer
      : (l.field === target.field || l.timeField === target.field) &&
        !Object.hasOwn(overrides, l.id),
  );
  // Keep the current scene for repeated names. Avoid the invisible first frame of a fade.
  const active = matches.find((l) => l.start <= frame && frame < l.end);
  const layer =
    active ?? matches.find((l) => l.format !== "initial") ?? matches[0];
  if (!layer) return;
  if (frame >= layer.hold && frame < layer.release) return frame;
  return Math.floor((layer.hold + layer.release) / 2);
}
