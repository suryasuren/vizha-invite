import test from "node:test";
import assert from "node:assert/strict";
import { artworkReadiness } from "../../src/lib/browser/artwork-readiness.js";

test("only the active artwork wait can complete, including after a late decode", async () => {
  let dispose, finish;
  const readiness = artworkReadiness({
    onDispose(fn) {
      dispose = fn;
    },
  });
  const stale = readiness.wait([
    new Promise((resolve) => {
      finish = resolve;
    }),
  ]);
  const current = readiness.wait([Promise.resolve()]);
  finish();
  await assert.rejects(stale, { name: "AbortError" });
  await current;
  const pending = readiness.wait([new Promise(() => {})]);
  dispose();
  await assert.rejects(pending, { name: "AbortError" });
});

test("a stalled decode reaches its deadline and subsequent attempts work", async () => {
  const readiness = artworkReadiness({ onDispose() {} }, 5);
  await assert.rejects(readiness.wait([new Promise(() => {})]), {
    name: "TimeoutError",
  });
  await assert.rejects(
    readiness.wait([Promise.reject(new Error("broken image"))]),
    /broken image/,
  );
  await readiness.wait([]);
});
