import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  authenticateWebhook,
  supportedWebhook,
} from "../../src/server/payments/webhook.js";
import { razorpayClient } from "../../src/server/payments/razorpay.js";

test("authenticated inbox descriptors retain no provider customer payload or secret", () => {
  const raw = Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            order_id: "order_fixture",
            email: "private@example.invalid",
            notes: { integration: "vizha-test" },
          },
        },
      },
    }),
  );
  const signature = createHmac("sha256", "fixture-secret")
    .update(raw)
    .digest("hex");
  const event = authenticateWebhook(raw, signature, "evt_fixture", [
    "rotated-secret",
    "fixture-secret",
  ]);
  assert.deepEqual(event, {
    eventId: "evt_fixture",
    type: "payment.captured",
    orderId: "order_fixture",
    requiresRecord: true,
  });
  assert(supportedWebhook(event));
  assert.throws(
    () =>
      authenticateWebhook(raw, signature, "evt_fixture", ["rotated-secret"]),
    /signature/,
  );
  assert.throws(
    () =>
      authenticateWebhook(raw, signature, "invalid event id", [
        "fixture-secret",
      ]),
    /event ID/,
  );
});

test("worker cancellation interrupts a provider response stream with a safe error", async () => {
  const controller = new AbortController();
  const api = razorpayClient(
    { keyId: "rzp_test_fixture", secret: "private-fixture" },
    async (_url, options) => {
      assert(options.signal instanceof AbortSignal);
      const stream = new ReadableStream({
        start(target) {
          target.enqueue(new TextEncoder().encode('{"private":'));
        },
      });
      setTimeout(() => controller.abort(), 10);
      return new Response(stream);
    },
    { signal: controller.signal },
  );
  const started = performance.now();
  await assert.rejects(
    api("orders/order_fixture"),
    (error) =>
      error.status === 502 && !error.message.includes("private-fixture"),
  );
  assert(performance.now() - started < 1000);
});
