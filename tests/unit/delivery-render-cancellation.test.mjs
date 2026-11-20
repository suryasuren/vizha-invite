import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderDelivery } from "../../scripts/lib/render-delivery.mjs";

test("cancelled rendering does not allocate a browser context", async () => {
  let allocations = 0;
  await assert.rejects(
    renderDelivery(
      {
        newContext: async () => {
          allocations++;
        },
      },
      {},
      { signal: AbortSignal.abort() },
    ),
  );
  assert.equal(allocations, 0);
});

test("worker cancellation closes a stuck render context", async () => {
  const doc = JSON.parse(
    await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
  );
  const controller = new AbortController();
  let entered,
    rejectPage,
    closed = 0;
  const started = new Promise((resolve) => {
    entered = resolve;
  });
  const context = {
    route: async () => {},
    newPage: () =>
      new Promise((_resolve, reject) => {
        rejectPage = reject;
        entered();
      }),
    close: async () => {
      closed++;
      rejectPage?.(Error("Render context closed"));
    },
  };
  const work = renderDelivery({ newContext: async () => context }, doc, {
    offline: true,
    signal: controller.signal,
  });
  const rejection = assert.rejects(work, /Render context closed/);
  await started;
  controller.abort();
  await rejection;
  assert(closed >= 1);
});

test("render initialization failure closes its allocated context", async () => {
  const doc = JSON.parse(
    await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
  );
  let closed = 0;
  await assert.rejects(
    renderDelivery(
      {
        newContext: async () => ({
          route: async () => {
            throw Error("Routing failed");
          },
          close: async () => {
            closed++;
          },
        }),
      },
      doc,
      { offline: true },
    ),
    /Routing failed/,
  );
  assert.equal(closed, 1);
});
