import test from "node:test";
import assert from "node:assert/strict";
import { tsImport } from "tsx/esm/api";

const { wording, editFrame } = await tsImport(
  "../../src/features/video/video-words.ts",
  import.meta.url,
);
const title = {
  id: "title",
  field: "name",
  format: "plain",
  start: 4,
  hold: 12,
  release: 24,
  end: 30,
};
const closing = {
  ...title,
  id: "closing",
  start: 100,
  hold: 112,
  release: 124,
  end: 130,
};

test("Linked titles, initials, independent wording, and hidden lines", () => {
  const fields = { name: "  A\u0301da  " };
  assert.equal(wording(title, fields, {}), "Áda");
  assert.equal(wording({ ...title, format: "initial" }, fields, {}), "Á");
  assert.equal(
    wording({ ...closing, prefix: "With ", suffix: "!" }, fields, {}),
    "With Áda!",
  );
  assert.equal(
    wording({ ...closing, prefix: "With " }, fields, { closing: "New" }),
    "New",
  );
  assert.equal(wording(closing, fields, { closing: "" }), "");
  assert.equal(wording({ ...closing, prefix: "With " }, { name: " " }, {}), "");
});

test("Text uses calendar days independent of the browser time zone and formats optional clock values", () => {
  const fields = { date: "2027-01-15", time: "18:30", city: "Town" };
  const line = (format, field = "date") =>
    wording({ ...title, format, field, timeField: "time" }, fields, {});
  assert.equal(line("weekday"), "Friday");
  assert.equal(line("fullDate"), "Friday, 15 January 2027");
  assert.equal(line("longDate"), "15 January 2027");
  assert.equal(line("upperDate"), "15 JANUARY 2027");
  assert.equal(line("clock", "time"), "6:30 PM");
  assert.equal(line("cityTime", "city"), "Town   ·   6:30 PM");
  fields.time = "00:05";
  assert.equal(line("clock", "time"), "12:05 AM");
  fields.time = "";
  assert.equal(line("cityTime", "city"), "Town");
});

test("Seek to fully visible linked text, respecting the current scene and overrides", () => {
  const rows = [title, closing];
  const target = { field: "name" };
  assert.equal(editFrame(rows, target, {}, 0), 18);
  assert.equal(editFrame(rows, target, {}, 113), 113);
  assert.equal(editFrame(rows, target, {}, 129), 118);
  assert.equal(editFrame(rows, target, { title: "own" }, 18), 118);
  assert.equal(editFrame(rows, { layer: "title" }, { title: "own" }, 118), 18);
  assert.equal(
    editFrame(rows, target, { title: "", closing: "" }, 0),
    undefined,
  );
  assert.equal(
    editFrame([{ ...title, timeField: "hour" }], { field: "hour" }, {}, 0),
    18,
  );
});
