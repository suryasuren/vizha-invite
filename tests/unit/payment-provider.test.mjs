import test from "node:test";
import assert from "node:assert/strict";
import { razorpayClient } from "../../src/server/payments/razorpay.js";

const config = { keyId: "rzp_test_fixture", secret: "private-test-secret" };
const safeFailure = (error) => {
  assert.equal(error.status, 502);
  assert.equal(
    error.message,
    "Razorpay could not be reached. Check payment status before trying again.",
  );
  return true;
};

test("payment responses preserve valid JSON and protect provider credentials", async () => {
  const value = { id: "order_fixture", notes: { name: "விழா 🎉" } };
  let calls = 0;
  const api = razorpayClient(config, async (url, options) => {
    calls++;
    assert.equal(url, "https://api.razorpay.com/v1/orders");
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.equal(options.signal.aborted, false);
    assert.deepEqual(JSON.parse(options.body), { amount: 100 });
    return Response.json(value);
  });
  assert.deepEqual(await api("orders", { amount: 100 }), value);
  assert.equal(calls, 1);
});

test("malformed and oversized payment responses fail safely without replaying a POST", async () => {
  const corrupt = Buffer.concat([
    Buffer.from('{"secret":"'),
    Buffer.from([0xc3]),
    Buffer.from('"}'),
  ]);
  for (const response of [
    new Response("private-provider-details", { status: 500 }),
    new Response("{invalid"),
    new Response(corrupt),
    new Response("null"),
    new Response("[]"),
    new Response('"private-provider-details"'),
    new Response(null, { status: 204 }),
    new Response("{}", { headers: { "Content-Length": "1048577" } }),
    new Response(" ".repeat(1048577), {
      headers: { "Content-Length": "2" },
    }),
  ]) {
    let calls = 0;
    const api = razorpayClient(config, async () => {
      calls++;
      return response;
    });
    await assert.rejects(api("orders", { amount: 100 }), safeFailure);
    assert.equal(calls, 1);
    assert.equal(response.body?.locked || false, false);
  }
});

test("payment deadline covers headers and body; stalled cancellation cannot hold a request open", async () => {
  let signal;
  let cancelled = false;
  let calls = 0;
  const api = razorpayClient(
    config,
    async (_url, options) => {
      calls++;
      signal = options.signal;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(Buffer.from('{"id":'));
          },
          cancel() {
            cancelled = true;
            return new Promise(() => {});
          },
        }),
      );
    },
    { timeoutMs: 30 },
  );
  await assert.rejects(api("orders", { amount: 100 }), safeFailure);
  assert.equal(signal.aborted, true);
  assert.equal(cancelled, true);
  assert.equal(calls, 1);
});

test("payment timeout before response headers aborts the transport and never retries", async () => {
  let calls = 0;
  const api = razorpayClient(
    config,
    (_url, { signal }) => {
      calls++;
      return new Promise((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        }),
      );
    },
    { timeoutMs: 10 },
  );
  await assert.rejects(api("orders", { amount: 100 }), safeFailure);
  assert.equal(calls, 1);
});

test("rejected payment responses cancel unread bodies without waiting for cancellation", async () => {
  let cancelled = false;
  const api = razorpayClient(
    config,
    async () =>
      new Response(
        new ReadableStream({
          cancel() {
            cancelled = true;
            return new Promise(() => {});
          },
        }),
        { status: 429 },
      ),
  );
  await assert.rejects(api("orders"), safeFailure);
  assert.equal(cancelled, true);
});
