import test from "node:test";
import assert from "node:assert/strict";
import {
  applyTemplateDate,
  isoDate,
  templateDateModel,
  templateDatePlacements,
} from "../../src/features/personalization/template-dates.js";

const layer = (id, label, text) => ({ id, label, text });

test("a full English date layer becomes a calendar and updates the weekday", () => {
  const layers = [
    layer("d", "Date", "24 January 2027"),
    layer("w", "Day", "Sunday"),
  ];
  const model = templateDateModel(layers, "en");
  assert.equal(isoDate(model.groups.main.date), "2027-01-24");
  assert.equal(
    templateDatePlacements(model, ["d", "w"]).get("d").mode,
    "replace",
  );
  const changes = applyTemplateDate(layers, "en", "main", "2027-05-07");
  assert.equal(changes.d, "7 May 2027");
  assert.equal(changes.w, "Friday");
});

test("numeric dates keep their separator and padding", () => {
  const layers = [layer("d", "Date", "05.02.2027")];
  const changes = applyTemplateDate(layers, "en", "main", "2027-11-09");
  assert.equal(changes.d, "09.11.2027");
});

test("a split day and month-year in Tamil update together", () => {
  const layers = [
    layer("day", "Date · day", "24"),
    layer("my", "Date · month and year", "ஜனவரி 2027"),
  ];
  const model = templateDateModel(layers, "ta");
  const placements = templateDatePlacements(model, ["day", "my"]);
  assert.equal(placements.get("day").mode, "replace");
  assert.equal(placements.get("my").mode, "hidden");
  const changes = applyTemplateDate(layers, "ta", "main", "2027-05-07");
  assert.equal(changes.day, "7");
  assert.equal(changes.my, "மே 2027");
});

test("a reception date is its own group", () => {
  const layers = [
    layer("w", "Wedding date", "24 January 2027"),
    layer("r", "Reception date", "25 January 2027"),
  ];
  const model = templateDateModel(layers, "en");
  assert.ok(model.groups.reception);
  const changes = applyTemplateDate(layers, "en", "reception", "2027-03-02");
  assert.equal(changes.r, "2 March 2027");
  assert.equal(changes.w, undefined);
});

test("a two-day range moves together", () => {
  const layers = [layer("r", "Wedding dates", "15.11.2026  -  16.11.2026")];
  const changes = applyTemplateDate(layers, "en", "main", "2027-05-07");
  assert.equal(changes.r, "07.05.2027  -  08.05.2027");
});

test("split day, month and weekday layers update in every translated language", () => {
  const samples = {
    hi: ["दिसंबर 2026", "सोमवार · सायं 6.00 बजे से", "जनवरी 2027", "बुधवार"],
    te: ["డిసెంబర్ 2026", "సోమవారం · సాయంత్రం", "జనవరి 2027", "బుధవారం"],
    kn: ["ಡಿಸೆಂಬರ್ 2026", "ಸೋಮವಾರ · ಸಂಜೆ", "ಜನವರಿ 2027", "ಬುಧವಾರ"],
    ml: ["ഡിസംബർ 2026", "തിങ്കളാഴ്ച · വൈകുന്നേരം", "ജനുവരി 2027", "ബുധനാഴ്ച"],
  };
  for (const [language, [month, weekday, nextMonth, nextDay]] of Object.entries(
    samples,
  )) {
    const layers = [
      layer("day", "Date · day", "14"),
      layer("month", "Date · month and year", month),
      layer("time", "Reception · weekday and time", weekday),
    ];
    const model = templateDateModel(layers, language);
    assert.equal(isoDate(model.groups.main.date), "2026-12-14", language);
    const changes = applyTemplateDate(layers, language, "main", "2027-01-20");
    assert.equal(changes.day, "20", language);
    assert.equal(changes.month, nextMonth, language);
    assert(changes.time.startsWith(nextDay), language);
  }
});
