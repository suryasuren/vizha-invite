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

const weekday = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  timeZone: "UTC",
});
const longDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const characters = new Intl.Segmenter("en", { granularity: "grapheme" });
const clean = (v: string) => v.trim().normalize("NFC");

function clock(value: string) {
  if (!value) return "";
  const [hour, minute] = value.split(":");
  return (
    (Number(hour) % 12 || 12) +
    ":" +
    minute +
    (Number(hour) >= 12 ? " PM" : " AM")
  );
}

export function wording(
  layer: Placement,
  fields: Record<string, string>,
  overrides: Record<string, string>,
) {
  if (Object.hasOwn(overrides, layer.id)) return clean(overrides[layer.id]);
  const fmt = layer.format;
  let text = clean(fields[layer.field] ?? "");
  if (fmt === "cityTime")
    text = [text, clock(fields[layer.timeField!] ?? "")]
      .filter(Boolean)
      .join("   ·   ");
  else if (fmt === "clock") text = clock(text);
  else if (fmt === "initial")
    text = characters.segment(text).containing(0)?.segment ?? "";
  else if (text && fmt !== "plain") {
    const date = new Date(text + "T00:00:00Z");
    if (!Number.isFinite(date.getTime())) return "";
    const day = weekday.format(date),
      full = longDate.format(date);
    text = {
      weekday: day,
      longDate: full,
      fullDate: day + ", " + full,
      upperDate: full.toUpperCase(),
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
