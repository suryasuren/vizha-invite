import test from "node:test";
import assert from "node:assert/strict";
import {
  editFieldText,
  fieldText,
} from "../../src/features/personalization/field-text.js";

test("single-line fields keep spaces and represent each line break once", () => {
  const original = "முகிலன்\r\n&\nநிலா  ·  காலை 10.30 மணி";
  const text = fieldText(original);
  assert.equal(text, "முகிலன் & நிலா  ·  காலை 10.30 மணி");
  assert.equal(editFieldText(original, text), original);
});

test("editing a single line preserves breaks outside the change", () => {
  const original = "Welcome\nto our wedding\nin Chennai";
  assert.equal(
    editFieldText(original, fieldText(original) + "!"),
    original + "!",
  );
  assert.equal(
    editFieldText(original, "Welcome to our reception in Chennai"),
    "Welcome\nto our reception\nin Chennai",
  );
  assert.equal(
    editFieldText(original, "Welcome everyone"),
    "Welcome\neveryone",
  );
  assert.equal(editFieldText(original, ""), "");
});
