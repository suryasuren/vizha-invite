import test from "node:test";
import assert from "node:assert/strict";
import { paymentStore } from "../../src/server/payments/store.js";

const config = {
  keyId: "rzp_test_deadlinefixture",
  dataKey: "cd".repeat(32),
  storage: "postgres",
};
const timeout = (error) => {
  assert.equal(error.code, "ETIMEDOUT");
  assert.equal(error.message, "Payment storage deadline exceeded.");
  return true;
};
const never = () => new Promise(() => {});

// In-memory stand-in for the PostgreSQL object store API.
function memoryStores(records = new Map()) {
  return (options) => ({
    async get(key) {
      assert.match(options.name, /^payments-test-[0-9a-f]{16}$/);
      return records.get(key) ?? null;
    },
    async set(key, value, { onlyIfNew } = {}) {
      if (onlyIfNew && records.has(key)) return { modified: false, etag: "" };
      records.set(key, value);
      return { modified: true, etag: "" };
    },
  });
}

test("hosted payment storage keeps atomic encrypted records", async () => {
  const records = new Map();
  const make = () =>
    paymentStore(config, undefined, { storeFactory: memoryStores(records) });
  assert.equal(await make().get("absent"), null);
  const value = { owner: "private-fixture-owner", amount: 118 };
  const writes = await Promise.all(
    Array.from({ length: 8 }, () => make().insert("claim-fixture", value)),
  );
  assert.equal(writes.filter(Boolean).length, 1);
  assert.deepEqual(await make().get("claim-fixture"), value);
  assert(![...records.values()].some((body) => body.includes(value.owner)));
});

test("stalled hosted reads stop at the deadline", async () => {
  const store = paymentStore(config, undefined, {
    storeFactory: () => ({ get: never }),
    timeoutMs: 25,
  });
  const started = performance.now();
  await assert.rejects(store.get("claim-fixture"), timeout);
  assert(performance.now() - started < 1000);
});

test("a timed-out atomic write remains recoverable without repeating the write", async () => {
  const records = new Map();
  let writes = 0;
  const memory = memoryStores(records);
  const store = paymentStore(config, undefined, {
    timeoutMs: 25,
    storeFactory: (options) => ({
      ...memory(options),
      async set(key, value) {
        writes++;
        records.set(key, value);
        return never();
      },
    }),
  });
  const value = { receipt: "uncertain-fixture" };
  await assert.rejects(store.insert("claim-fixture", value), timeout);
  assert.deepEqual(await store.get("claim-fixture"), value);
  assert.equal(writes, 1, "Recovery reads the claim; it does not rewrite it");
});

test("payment storage rejects invalid deadlines before storage access", () => {
  for (const timeoutMs of [0, -1, 5001, 1.5, Infinity, NaN])
    assert.throws(
      () => paymentStore(config, undefined, { timeoutMs }),
      /deadline/,
    );
});

test("worker cancellation stops hosted storage calls", async () => {
  const controller = new AbortController();
  let calls = 0;
  const store = paymentStore(config, undefined, {
    signal: controller.signal,
    storeFactory: () => ({
      get() {
        calls++;
        controller.abort();
        return never();
      },
    }),
  });
  await assert.rejects(store.get("cancelled-worker"));
  await assert.rejects(store.get("cancelled-worker"));
  assert.equal(calls, 1);
});
