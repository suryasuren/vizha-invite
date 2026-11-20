import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  catalogueAliasMetadata,
  catalogueAliasResponse,
} from "../../src/server/catalogue-asset-alias.js";
const ref = "iazmkcioiqbksdnuwukq",
  bytes = Buffer.from("generated immutable font fixture");
const hash = createHash("sha256").update(bytes).digest("hex"),
  target = `https://${ref}.supabase.co/storage/v1/object/public/catalogue-assets-public/products/VI-01-0001/${hash}.woff2`;
const request = (headers = {}) =>
  new Request(
    "https://staging.example/assets/invitations/invitation-0001/tamil-400.woff2",
    { headers },
  );
test("legacy catalogue alias returns verified original bytes without following redirects", async () => {
  const result = await catalogueAliasResponse(
    target,
    ref,
    request(),
    async (url, options) => {
      assert.equal(url, target);
      assert.equal(options.redirect, "error");
      assert.equal(options.credentials, "omit");
      return new Response(bytes, {
        headers: {
          "Content-Type": "font/woff2",
          "Content-Length": String(bytes.length),
        },
      });
    },
  );
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("location"), null);
  assert.equal(result.headers.get("content-type"), "font/woff2");
  assert.deepEqual(Buffer.from(await result.arrayBuffer()), bytes);
});
test("alias rejects foreign origins, private buckets, credentials and non-immutable paths before fetching", async () => {
  for (const url of [
    target.replace(ref, "anotherprojectaaaaaa"),
    target.replace("/public/", "/private/"),
    target.replace(hash, "mutable"),
    target.replace(".woff2", ".svg"),
    target + "?download=1",
    target.replace("https://", "https://user:secret@"),
    target.replace("products/", "products/%2e%2e/"),
  ]) {
    assert.equal(catalogueAliasMetadata(url, ref), null);
    const result = await catalogueAliasResponse(url, ref, request(), () => {
      throw Error("must not fetch");
    });
    assert.equal(result.status, 404);
  }
});
test("alias rejects upstream errors, incorrect MIME, lengths and checksum", async () => {
  for (const response of [
    new Response(null, { status: 307, headers: { Location: target } }),
    new Response(bytes, { headers: { "Content-Type": "text/html" } }),
    new Response(bytes, {
      headers: { "Content-Type": "font/woff2", "Content-Length": "10485761" },
    }),
    new Response(bytes, {
      headers: { "Content-Type": "font/woff2", "Content-Length": "1" },
    }),
    new Response("corrupt", { headers: { "Content-Type": "font/woff2" } }),
  ]) {
    const result = await catalogueAliasResponse(
      target,
      ref,
      request(),
      async () => response,
    );
    assert.equal(result.status, 503);
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.equal(response.body?.locked || false, false);
  }
});
test("streamed alias bytes cannot exceed the limit without a content length", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    pull(controller) {
      controller.enqueue(new Uint8Array(1024 * 1024));
    },
    cancel() {
      cancelled = true;
    },
  });
  const result = await catalogueAliasResponse(
    target,
    ref,
    request(),
    async () =>
      new Response(body, { headers: { "Content-Type": "font/woff2" } }),
  );
  assert.equal(result.status, 503);
  assert(cancelled);
});
test("immutable ETag revalidation and caller cancellation perform no download", async () => {
  const cached = await catalogueAliasResponse(
    target,
    ref,
    request({ "If-None-Match": `"${hash}"` }),
    () => {
      throw Error("must not fetch");
    },
  );
  assert.equal(cached.status, 304);
  const controller = new AbortController();
  controller.abort();
  const stopped = await catalogueAliasResponse(
    target,
    ref,
    new Request(request(), { signal: controller.signal }),
    () => {
      throw Error("must not fetch");
    },
  );
  assert.equal(stopped.status, 503);
});
