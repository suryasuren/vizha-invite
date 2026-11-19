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
