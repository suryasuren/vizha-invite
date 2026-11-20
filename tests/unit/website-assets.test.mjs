import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  websiteAsset,
  readWebsiteAsset,
  websiteAssetResponse,
} from "../../src/server/website-assets.js";
const pathname = "/assets/preview-watermark.svg";
const bytes = await readFile("tests/fixtures/r2-watermark.svg");

test("R2 asset reads pin the origin, reject redirects, verify content, and forward no cookies", async () => {
  const body = await readWebsiteAsset(pathname, {
    fetchImpl: async (url, options) => {
      assert.match(
        url,
        /^https:\/\/assets\.vizhainvites\.com\/website\/[a-f0-9]{64}\/preview-watermark\.svg$/,
      );
      assert.equal(options.redirect, "error");
      assert.equal(options.headers, undefined);
      return new Response(bytes, {
        headers: { "Content-Type": "image/svg+xml" },
      });
    },
  });
  assert.deepEqual(body, bytes);
  for (const invalid of [
    "__proto__",
    "/assets/../private.psd",
    "https://evil.example/image.png",
    "/assets/missing.png",
  ]) {
    assert.equal(websiteAsset(invalid), null);
    await assert.rejects(
      readWebsiteAsset(invalid, {
        fetchImpl: () => assert.fail("must not fetch"),
      }),
      /Unknown/,
    );
  }
});

test("corrupt, oversized and wrong-type R2 objects fail closed", async () => {
  for (const response of [
    new Response(Buffer.alloc(bytes.length, 65), {
      headers: { "Content-Type": "image/svg+xml" },
    }),
    new Response(Buffer.alloc(bytes.length + 1), {
      headers: { "Content-Type": "image/svg+xml" },
    }),
    new Response(bytes, { headers: { "Content-Type": "text/html" } }),
    new Response("unavailable", { status: 503 }),
  ]) {
    await assert.rejects(
      readWebsiteAsset(pathname, { fetchImpl: async () => response }),
    );
  }
});

test("same-origin asset delivery supports cache validation and recovers after a non-cacheable outage", async (t) => {
  let available = false;
  t.mock.method(globalThis, "fetch", async () =>
    available
      ? new Response(bytes, { headers: { "Content-Type": "image/svg+xml" } })
      : new Response(null, { status: 503 }),
  );
  const request = new Request(`https://app.example${pathname}`);
  const failed = await websiteAssetResponse(pathname, request);
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get("cache-control"), "no-store");
  available = true;
  const healthy = await websiteAssetResponse(pathname, request);
  assert.equal(healthy.status, 200);
  assert.equal(healthy.headers.get("x-asset-storage"), "r2");
  assert.deepEqual(Buffer.from(await healthy.arrayBuffer()), bytes);
  const cached = await websiteAssetResponse(
    pathname,
    new Request(request, {
      headers: { "if-none-match": healthy.headers.get("etag") },
    }),
  );
  assert.equal(cached.status, 304);
  assert.equal(
    await websiteAssetResponse("/assets/missing.png", request),
    null,
  );
});

test("immutable R2 reads retry a transient response or network failure once within one deadline", async () => {
  for (const first of ["network", "unavailable"]) {
    const signals = [];
    const body = await readWebsiteAsset(pathname, {
      fetchImpl: async (_url, options) => {
        signals.push(options.signal);
        if (signals.length === 1) {
          if (first === "network") throw new TypeError("fetch failed");
          return new Response(null, { status: 503 });
        }
        return new Response(bytes, {
          headers: { "Content-Type": "image/svg+xml" },
        });
      },
    });
    assert.deepEqual(body, bytes);
    assert.equal(signals.length, 2);
    assert.equal(signals[0], signals[1]);
  }
});

test("R2 retries are bounded and never retry integrity failures or rate limiting", async () => {
  for (const kind of [
    "unavailable",
    "corrupt",
    "wrong-type",
    "rate-limited",
    "retry-after",
    "missing-body",
  ]) {
    let calls = 0;
    await assert.rejects(
      readWebsiteAsset(pathname, {
        fetchImpl: async () => {
          calls++;
          if (kind === "unavailable")
            return new Response(null, { status: 503 });
          if (kind === "rate-limited")
            return new Response(null, { status: 429 });
          if (kind === "retry-after")
            return new Response(null, {
              status: 503,
              headers: { "Retry-After": "30" },
            });
          if (kind === "missing-body")
            return new Response(null, {
              headers: { "Content-Type": "image/svg+xml" },
            });
          return new Response(
            kind === "corrupt" ? Buffer.alloc(bytes.length, 65) : bytes,
            {
              headers: {
                "Content-Type":
                  kind === "wrong-type" ? "text/html" : "image/svg+xml",
              },
            },
          );
        },
      }),
    );
    assert.equal(calls, kind === "unavailable" ? 2 : 1);
  }
});

test("cancelled R2 reads never start or retry an upstream request", async () => {
  for (const preAborted of [true, false]) {
    const controller = new AbortController();
    let calls = 0;
    if (preAborted) controller.abort();
    await assert.rejects(
      readWebsiteAsset(pathname, {
        signal: controller.signal,
        fetchImpl: async () => {
          calls++;
          controller.abort();
          throw new TypeError("fetch failed");
        },
      }),
    );
    assert.equal(calls, preAborted ? 0 : 1);
  }
});
