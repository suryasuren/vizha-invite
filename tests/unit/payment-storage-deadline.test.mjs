import test from "node:test";
import assert from "node:assert/strict";
import { getStore } from "@netlify/blobs";
import { paymentStore } from "../../src/server/payments/store.js";

const config = {
  keyId: "rzp_test_deadlinefixture",
  dataKey: "cd".repeat(32),
  storage: "netlify",
};
const storeFactory = (options) =>
  getStore({
    ...options,
    siteID: "deadline-fixture",
    token: "no-provider-access",
    edgeURL: "https://blobs.invalid",
    uncachedEdgeURL: "https://blobs.invalid",
  });
const timeout = (error) => {
  assert.equal(error.code, "ETIMEDOUT");
  assert.equal(error.message, "Payment storage deadline exceeded.");
  return true;
};

test("hosted payment storage preserves atomic encrypted records through the real SDK", async () => {
  const records = new Map();
  const fetcher = async (url, options) => {
    assert.equal(new URL(url).hostname, "blobs.invalid");
    assert(options.signal instanceof AbortSignal);
    assert.equal(options.cache, "no-store");
    const key = new URL(url).pathname;
    if (options.method === "put") {
      assert.equal(options.headers["if-none-match"], "*");
      if (records.has(key)) return new Response(null, { status: 412 });
      records.set(key, options.body);
      return new Response(null, { status: 200 });
    }
    assert.equal(options.method, "get");
    return records.has(key)
      ? new Response(records.get(key))
      : new Response(null, { status: 404 });
  };
  const make = () => paymentStore(config, undefined, { fetcher, storeFactory });
  assert.equal(await make().get("absent"), null);
  const value = { owner: "private-fixture-owner", amount: 118 };
  const writes = await Promise.all(
    Array.from({ length: 8 }, () => make().insert("claim-fixture", value)),
  );
  assert.equal(writes.filter(Boolean).length, 1);
  assert.deepEqual(await make().get("claim-fixture"), value);
  assert(![...records.values()].some((body) => body.includes(value.owner)));
});

test("stalled hosted reads stop at the deadline and abort underlying network work", async () => {
  let requests = 0;
  let signal;
  const fetcher = async (_url, options) => {
    requests++;
    signal = options.signal;
    return new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      }),
    );
  };
  const store = paymentStore(config, undefined, {
    fetcher,
    storeFactory,
    timeoutMs: 25,
  });
  const started = performance.now();
  await assert.rejects(store.get("claim-fixture"), timeout);
  assert(performance.now() - started < 1000);
  assert(signal.aborted);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(
    requests,
    1,
    "The SDK must not issue another network request after expiry",
  );
});

test("a timed-out atomic write remains recoverable without repeating the write", async () => {
  let encrypted;
  let requests = 0;
  const fetcher = async (_url, options) => {
    requests++;
    if (options.method === "get") return new Response(encrypted);
    assert.equal(options.headers["if-none-match"], "*");
    encrypted = options.body;
    return new Promise((_, reject) =>
      options.signal.addEventListener(
        "abort",
        () => reject(options.signal.reason),
        { once: true },
      ),
    );
  };
  const store = paymentStore(config, undefined, {
    fetcher,
    storeFactory,
    timeoutMs: 25,
  });
  const value = { receipt: "uncertain-fixture" };
  await assert.rejects(store.insert("claim-fixture", value), timeout);
  assert.equal(requests, 1);
  assert.deepEqual(await store.get("claim-fixture"), value);
  assert.equal(
    requests,
    2,
    "Recovery reads the immutable claim; it does not repeat the write",
  );
});

test("payment storage rejects invalid deadlines before network access", () => {
  for (const timeoutMs of [0, -1, 5001, 1.5, Infinity, NaN])
    assert.throws(
      () => paymentStore(config, undefined, { timeoutMs }),
      /deadline/,
    );
});

test("worker cancellation aborts hosted storage without scheduling SDK retries", async () => {
  const controller = new AbortController();
  let requests = 0;
  const store = paymentStore(config, undefined, {
    storeFactory,
    signal: controller.signal,
    fetcher: async (_url, options) => {
      requests++;
      return new Promise((_, reject) => {
        options.signal.addEventListener(
          "abort",
          () => reject(options.signal.reason),
          { once: true },
        );
        controller.abort();
      });
    },
  });
  await assert.rejects(store.get("cancelled-worker"));
  await assert.rejects(store.get("cancelled-worker"));
  assert.equal(requests, 1);
});
