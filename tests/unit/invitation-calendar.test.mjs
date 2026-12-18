import test from "node:test";
import assert from "node:assert/strict";
import { moveMonth } from "../../src/features/personalization/invitation-calendar.js";

test("calendar navigation clamps days to the target month", () => {
  assert.equal(moveMonth(Date.UTC(2027, 0, 31), 1), Date.UTC(2027, 1, 28));
  assert.equal(moveMonth(Date.UTC(2028, 2, 31), -1), Date.UTC(2028, 1, 29));
  assert.equal(moveMonth(Date.UTC(2028, 1, 29), 12), Date.UTC(2029, 1, 28));
});

test("calendar navigation keeps the civil date across year boundaries", () => {
  assert.equal(moveMonth(Date.UTC(2026, 11, 24), 1), Date.UTC(2027, 0, 24));
  assert.equal(moveMonth(Date.UTC(2027, 0, 1), -1), Date.UTC(2026, 11, 1));
});
