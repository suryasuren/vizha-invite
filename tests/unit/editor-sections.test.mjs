import test from "node:test";
import assert from "node:assert/strict";
import {
  editorLabel,
  editorSection,
} from "../../src/features/personalization/editor-sections.js";

test("Invitation fields group by purpose, including layered monograms", () => {
  assert.equal(editorSection("Groom name | editable"), "Names");
  assert.equal(editorSection("Reception · weekday and time"), "Date and time");
  assert.equal(editorSection("Venue name line 1"), "Venue");
  assert.equal(editorSection("Reception", true), "Venue");
  assert.equal(editorSection("D · live gold letter"), "Monogram");
  assert.equal(editorSection("Wedding invitation heading"), "Wording");
});

test("Editor labels preserve meaningful wording and omit production suffixes", () => {
  assert.equal(editorLabel("Venue locality — SAMPLE"), "Venue locality");
  assert.equal(
    editorLabel("Engagement day and time | editable sample"),
    "Day and time",
  );
  assert.equal(
    editorLabel("Tamil verse line 1 | editable"),
    "Tamil verse line 1",
  );
  assert.equal(editorLabel("N · burgundy relief"), "N · Shadow");
  assert.equal(editorLabel("N · live gold letter"), "N · Gold");
  assert.equal(editorLabel("Couplet · first line"), "Couplet · first line");
});

test("Older numbered name and event labels go under Details", () => {
  assert.equal(editorSection("03 · Groom — அரவிந்தன்"), "Names");
  assert.equal(editorLabel("05 · Bride — மதுமிதா"), "Bride name");
  assert.equal(editorSection("Wedding dates"), "Date and time");
  assert.equal(editorSection("Reception street"), "Venue");
});
