import assert from "node:assert/strict";
import { test } from "node:test";
import initialize from "../../src/lib/browser/network.js";

function client(fetch, signal) {
  const services = {};
  initialize({ fetch, signal }, services);
  return services.VizhaNetwork;
}

test("concurrent GETs share one request, then allow a fresh retry", async () => {
  let calls = 0;
  const network = client(async () => {
    calls++;
    return Response.json({ ok: true });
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
  let calls = 0,
    cancelled = false;
  const network = client(async () => {
    if (++calls > 1) return Response.json({ recovered: true });
    return new Response(
      new ReadableStream({
        cancel() {
          cancelled = true;
        },
      }),
      {
        headers: { "Content-Type": "application/json" },
      },
    );
  });
  await assert.rejects(network.json("/slow", 10), { name: "TimeoutError" });
  assert(cancelled);
  assert.deepEqual(await network.json("/slow", 100), { recovered: true });
});

test("HTTP and malformed responses expose no response internals and close streams", async () => {
  for (const response of [
    new Response("private diagnostics", { status: 503 }),
    new Response("<html>secret</html>"),
    new Response(new Uint8Array([0xff]), {
      headers: { "Content-Type": "application/json" },
    }),
  ]) {
    await assert.rejects(
      client(async () => response).json("/missing"),
      /Try again/,
    );
    assert.equal(response.body.locked, false);
  }
});

test("downloads enforce decoded size even with a misleading Content-Length", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(2 * 1024 * 1024 + 1));
    },
    cancel() {
      cancelled = true;
    },
  });
  await assert.rejects(
    client(
      async () =>
        new Response(body, {
          headers: { "Content-Length": "1" },
        }),
    ).text("/oversized"),
    /Try again/,
  );
  assert(cancelled);
});

test("asset requests are bounded, queued FIFO and aborted without starting queued fetches", async () => {
  const controller = new AbortController();
  const started = [];
  const network = client(async (url, options) => {
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.redirect, "error");
    started.push(url);
    return new Response(new ReadableStream());
  }, controller.signal);
  const results = Promise.allSettled(
    Array.from({ length: 12 }, (_, i) => network.blob(`/asset-${i}`)),
  );
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(started, ["/asset-0", "/asset-1", "/asset-2", "/asset-3"]);
  controller.abort();
  for (const result of await results) {
    assert.equal(result.status, "rejected");
    assert.equal(result.reason.name, "AbortError");
  }
  assert.equal(started.length, 4);
});

test("blob bytes and MIME survive the bounded download", async () => {
  const blob = await client(
    async () =>
      new Response(new Uint8Array([0, 255, 1]), {
        headers: { "Content-Type": "font/woff2" },
      }),
  ).blob("/font.woff2");
  assert.equal(blob.type, "font/woff2");
  assert.deepEqual(
    new Uint8Array(await blob.arrayBuffer()),
    new Uint8Array([0, 255, 1]),
  );
});
