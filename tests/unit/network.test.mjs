import assert from "node:assert/strict";
import { test } from "node:test";
import initialize from "../../src/lib/browser/network.js";

function client(fetch) {
  const services = {};
  initialize({ fetch, setTimeout, clearTimeout }, services);
  return services.VizhaNetwork;
}

test("concurrent GETs share one request, then allow a fresh retry", async () => {
  let calls = 0;
  const network = client(async () => {
    calls++;
    return { ok: true, json: async () => ({ ok: true }) };
  });
  const a = network.json("/designs"),
    b = network.json("/designs");
  assert.equal(a, b);
  assert.deepEqual(await a, { ok: true });
  assert.equal(calls, 1);
  await network.json("/designs");
  assert.equal(calls, 2);
});

test("timeout covers a stalled response body and releases the deduplication entry", async () => {
  let calls = 0;
  const network = client(async (_url, { signal }) => {
    calls++;
    return {
      ok: true,
      json: () =>
        calls > 1
          ? Promise.resolve({ recovered: true })
          : new Promise((_resolve, reject) =>
              signal.addEventListener(
                "abort",
                () => reject(new DOMException("Aborted", "AbortError")),
                { once: true },
              ),
            ),
    };
  });
  await assert.rejects(network.json("/slow", 5), { name: "AbortError" });
  assert.deepEqual(await network.json("/slow", 100), { recovered: true });
});

test("HTTP failures expose a recoverable message instead of response internals", async () => {
  const network = client(async () => ({ ok: false }));
  await assert.rejects(network.json("/missing"), /Try again/);
});
