import assert from "node:assert/strict";
import test from "node:test";
import { providerWebhookFaults } from "../fixtures/provider-webhook-faults.mjs";

function setup() {
  const now = 1_800_000_000_000;
  const records = new Map([
    ["control", { orderId: "order_fixture", expiresAt: now + 600_000 }],
  ]);
  const received = [];
  const store = {
    get: async (key) => records.get(key),
    setJSON: async (key, value, options) => {
      if (options?.onlyIfNew && records.has(key)) return { modified: false };
      records.set(key, value);
      return { modified: true };
    },
  };
  const handler = providerWebhookFaults({
    now: () => now,
    store,
    readBody: async (request) => Buffer.from(await request.arrayBuffer()),
    authenticate: (raw, headers) => {
      if (headers.get("x-test-signature") !== "valid") throw Error("Invalid");
      return JSON.parse(raw.toString());
    },
    application: async (request) => {
      received.push(await request.text());
      return new Response("accepted");
    },
  });
  const call = (type, options = {}) => {
    const raw = JSON.stringify({
      eventId: `${type}_event`,
      type,
      orderId: options.orderId || "order_fixture",
    });
    return handler(
      new Request("https://staging.invalid/api/payments/webhook/", {
        method: "POST",
        headers: { "x-test-signature": options.signature || "valid" },
        body: raw,
      }),
    );
  };
  return { records, received, call, now };
}

test("provider fault fixture loses one acknowledgement atomically and preserves bytes on concurrent retries", async () => {
  const { call, received, records } = setup();
  const replies = await Promise.all(
    Array.from({ length: 6 }, () => call("order.paid")),
  );
  assert.equal(replies.filter((r) => r.status === 503).length, 1);
  assert.equal(replies.filter((r) => r.status === 200).length, 5);
  assert.equal(received.length, 6);
  assert.equal(new Set(received).size, 1);
  const attempts = [...records.entries()].filter(([key]) =>
    key.startsWith("attempts/"),
  );
  assert.equal(attempts.length, 6);
  assert(attempts.every(([, value]) => !Object.hasOwn(value, "body")));
});

test("provider fault fixture holds captured events until release and expires without intervention", async () => {
  const { call, received, records, now } = setup();
  assert.equal((await call("payment.captured")).status, 503);
  assert.equal(received.length, 0);
  records.get("control").releaseCaptured = true;
  assert.equal((await call("payment.captured")).status, 200);
  records.get("control").releaseCaptured = false;
  records.get("control").expiresAt = now;
  assert.equal((await call("payment.captured")).status, 200);
});

test("provider fault fixture delegates invalid signatures, unrelated orders and unsafe controls without injecting faults", async () => {
  const { call, records, now } = setup();
  assert.equal(
    (await call("order.paid", { signature: "invalid" })).status,
    200,
  );
  assert.equal(
    (await call("payment.captured", { orderId: "order_other" })).status,
    200,
  );
  records.get("control").expiresAt = now + 16 * 60_000;
  assert.equal((await call("payment.captured")).status, 200);
  assert.equal(
    [...records.keys()].filter((key) => key.startsWith("attempts/")).length,
    0,
  );
});
