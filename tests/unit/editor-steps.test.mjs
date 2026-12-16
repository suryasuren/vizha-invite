import test from "node:test";
import assert from "node:assert/strict";
import { planSteps } from "../../src/features/personalization/editor-steps.js";

test("Only populated invitation steps are shown, once across all pages", () => {
  assert.deepEqual(planSteps(["Details"]), ["Details"]);
  assert.deepEqual(planSteps(["Wording", "Details", "Wording"]), [
    "Details",
    "Wording",
  ]);
  assert.deepEqual(planSteps(["Wording", "Monogram"]), ["Wording", "Monogram"]);
  assert.deepEqual(
    planSteps(["Links", "Details", "Monogram", "Wording", "Details"]),
    ["Details", "Wording", "Monogram", "Links"],
  );
});
