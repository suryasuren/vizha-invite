import type { VideoMeta } from "../../features/admin/video-contracts";
import { BackendError } from "../environment";

// The public editor exposes independently edited lines as placement:<layer>.
// Only those approved lines can be replaced in a purchased film.
export function videoOrderInput(
  form: VideoMeta,
  fields?: Record<string, string>,
) {
  const invalid = () =>
    new BackendError(
      "Check the video wording and required fields before paying.",
      400,
      "INVALID_CART",
    );
  if (!fields || typeof fields !== "object" || Array.isArray(fields))
    throw invalid();
  const visible = new Set(
    form.layers.filter((l) => l.replacement === null).map((l) => l.field),
  );
  const placements = form.layers.filter((l) => l.replacement !== null);
  const allowed = new Set(form.fields.map((f) => f.id));
  for (const layer of placements) {
    const key = "placement:" + layer.id;
    if (!layer.override || !Object.hasOwn(fields, key)) throw invalid();
    allowed.add(key);
  }
  for (const [key, value] of Object.entries(fields))
    if (
      !allowed.has(key) ||
      typeof value !== "string" ||
      Array.from(value).length > 400 ||
      /[\p{C}\p{Zl}\p{Zp}]/u.test(value)
    )
      throw invalid();
  for (const field of form.fields) {
    if (!Object.hasOwn(fields, field.id)) {
      // A replaced city/time line can hide both of its inputs. The renderer
      // verifies the exact set against the private timeline, including timeField.
      if (!placements.length || visible.has(field.id)) throw invalid();
      continue;
    }
    const value = fields[field.id].trim();
    if (!value && field.required) throw invalid();
    if (
      value &&
      field.type === "time" &&
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
    )
      throw invalid();
    if (value && field.type === "date") {
      const date = new Date(value + "T00:00:00Z");
      if (
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value ||
        value.startsWith("0000")
      )
        throw invalid();
    }
  }
  return {
    values: Object.fromEntries(
      Object.entries(fields).filter(([key]) => !key.startsWith("placement:")),
    ),
    overrides: Object.fromEntries(
      placements.map((l) => [l.id, fields["placement:" + l.id]]),
    ),
  };
}
