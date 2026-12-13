import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  catalogueAliasMetadata,
  catalogueAliasResponse,
  catalogueAliasTarget,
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

function aliasPool(rows) {
  const pool = { reads: 0, failing: false, rows };
  pool.query = async (sql, values) => {
    pool.reads++;
    assert.match(sql, /FROM catalogue_asset_aliases ORDER BY path LIMIT \$1/);
    assert.deepEqual(values, [10001]);
    if (pool.failing)
      throw Object.assign(new Error("connect failed"), { code: "08006" });
    return { rows: pool.rows };
  };
  return pool;
}
const known = "/assets/invitations/invitation-0001/tamil-400.woff2";

test("unknown asset paths are answered from memory without a database query", async () => {
  const pool = aliasPool([{ path: known, target_url: target }]);
  let time = 0,
    verified = 0;
  const verify = async () => {
    verified++;
  };
  const clock = () => time;
  assert.equal(await catalogueAliasTarget(pool, known, verify, clock), target);
  for (let i = 0; i < 50; i++)
    assert.equal(
      await catalogueAliasTarget(pool, `/assets/probe-${i}.php`, verify, clock),
      null,
    );
  assert.equal(pool.reads, 1);
  assert.equal(verified, 1);
});

test("the alias table refreshes in the background, after an identity check", async () => {
  const pool = aliasPool([]);
  let time = 0;
  const order = [];
  const verify = async () => {
    order.push("verify");
  };
  const clock = () => time;
  assert.equal(await catalogueAliasTarget(pool, known, verify, clock), null);
  pool.rows = [{ path: known, target_url: target }];
  time += 5 * 60 * 1000;
  // Stale: answered from the previous table while the refresh runs.
  assert.equal(await catalogueAliasTarget(pool, known, verify, clock), null);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await catalogueAliasTarget(pool, known, verify, clock), target);
  assert.equal(pool.reads, 2);
  assert.deepEqual(order, ["verify", "verify"]);
});

test("an outage keeps the last table, reports once and backs off", async () => {
  const pool = aliasPool([{ path: known, target_url: target }]);
  let time = 0;
  const clock = () => time;
  const errors = [];
  const original = console.error;
  const originalLog = console.log;
  console.error = (line) => errors.push(JSON.parse(line));
  console.log = () => {};
  try {
    await catalogueAliasTarget(pool, known, undefined, clock);
    pool.failing = true;
    time += 5 * 60 * 1000;
    assert.equal(
      await catalogueAliasTarget(pool, known, undefined, clock),
      target,
    );
    await new Promise((resolve) => setImmediate(resolve));
    for (let i = 0; i < 20; i++)
      assert.equal(
        await catalogueAliasTarget(pool, known, undefined, clock),
        target,
      );
    assert.equal(pool.reads, 2);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].failure, "dependency_unavailable");
    time += 30 * 1000;
    pool.failing = false;
    await catalogueAliasTarget(pool, known, undefined, clock);
    assert.equal(pool.reads, 3);
  } finally {
    console.error = original;
    console.log = originalLog;
  }
});

test("a cold start without the database or identity fails visibly", async () => {
  const cold = aliasPool([]);
  cold.failing = true;
  await assert.rejects(
    catalogueAliasTarget(cold, known, undefined, () => 0),
    {
      code: "08006",
    },
  );
  const wrong = aliasPool([]);
  await assert.rejects(
    catalogueAliasTarget(wrong, known, async () => {
      throw new Error("identity mismatch");
    }),
  );
  assert.equal(wrong.reads, 0);
});

test("an alias table beyond the memory limit is refused", async () => {
  const pool = aliasPool(
    Array.from({ length: 10001 }, (_, i) => ({
      path: `/assets/a${i}.webp`,
      target_url: target,
    })),
  );
  await assert.rejects(
    catalogueAliasTarget(pool, known, undefined, () => 0),
    /in-memory limit/,
  );
});
