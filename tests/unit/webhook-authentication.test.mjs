import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  authenticateWebhook,
  supportedWebhook,
} from "../../src/server/payments/webhook.js";
import { razorpayClient } from "../../src/server/payments/razorpay.js";
import { paymentConfig } from "../../src/server/payments/config.js";

test("rotated webhook secrets accept delayed retries only during the bounded grace period", () => {
  const now = Date.parse("2026-11-19T12:00:00.000Z");
  const env = {
    RAZORPAY_MODE: "test",
    RAZORPAY_KEY_ID: "rzp_test_fixture",
    RAZORPAY_KEY_SECRET: "fixture-key",
    PAYMENT_DATA_KEY: "a".repeat(64),
    RAZORPAY_WEBHOOK_SECRET: "new-fixture-secret",
    RAZORPAY_WEBHOOK_SECRET_PREVIOUS: "old-fixture-secret",
    RAZORPAY_WEBHOOK_SECRET_PREVIOUS_EXPIRES_AT: new Date(
      now + 25 * 3600000,
    ).toISOString(),
  };
  const raw = Buffer.from(
    '{"event":"payment.captured","payload":{"payment":{"entity":{"order_id":"order_fixture"}}}}',
  );
  const oldSignature = createHmac(
    "sha256",
    env.RAZORPAY_WEBHOOK_SECRET_PREVIOUS,
  )
    .update(raw)
    .digest("hex");
  const newSignature = createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
    .update(raw)
    .digest("hex");
  assert(
    authenticateWebhook(
      raw,
      oldSignature,
      "evt_before_retirement",
      paymentConfig(env, now).webhookSecrets,
    ),
  );
  const retired = paymentConfig(env, now + 25 * 3600000).webhookSecrets;
  assert.throws(
    () =>
      authenticateWebhook(raw, oldSignature, "evt_after_retirement", retired),
    /signature/,
  );
  assert(
    authenticateWebhook(raw, newSignature, "evt_current_still_valid", retired),
  );
  for (const retirement of [
    "",
    "tomorrow",
    "2026-02-30T00:00:00.000Z",
    new Date(now + 27 * 3600000).toISOString(),
  ])
    assert.throws(
      () =>
        paymentConfig(
          { ...env, RAZORPAY_WEBHOOK_SECRET_PREVIOUS_EXPIRES_AT: retirement },
          now,
        ),
      /rotation/,
    );
  assert.throws(
    () => paymentConfig({ ...env, RAZORPAY_WEBHOOK_SECRET: "" }, now),
    /rotation/,
  );
});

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

test("refund and dispute callbacks retain references only and require provider confirmation", async () => {
  const { adjustments } =
    await import("../../src/server/payments/adjustments.js");
  const p = {
    id: "pay_demo",
    currency: "INR",
    amount: 29382,
    amount_refunded: 1000,
    status: "captured",
  };
  const first = {
    id: "rfnd_demo",
    payment_id: p.id,
    amount: 1000,
    currency: "INR",
    status: "processed",
    created_at: 1700000000,
  };
  const failed = { ...first, id: "rfnd_failed", status: "failed" };
  for (const type of [
    "refund.created",
    "refund.failed",
    "refund.processed",
    "payment.dispute.created",
    "payment.dispute.lost",
    "payment.authorized",
  ]) {
    const raw = Buffer.from(
      JSON.stringify({
        event: type,
        payload: {
          payment: { entity: { order_id: "order_demo" } },
          refund: {
            entity: { id: type === "refund.failed" ? failed.id : first.id },
          },
          dispute: { entity: { id: "disp_demo" } },
        },
      }),
    );
    const signature = createHmac("sha256", "secret").update(raw).digest("hex");
    const event = authenticateWebhook(raw, signature, "evt_demo", ["secret"]);
    assert(supportedWebhook(event));
    const api = async (path) =>
      path.startsWith("disputes/")
        ? { ...first, id: "disp_demo", status: "open" }
        : { items: [first, failed] };
    const details = await adjustments(api, p, event);
    assert.equal(details.refunds.length, 2);
    if (type.includes("dispute")) assert.equal(details.dispute.id, "disp_demo");
  }
  for (const items of [
    [first, first],
    [],
    [{ ...first, currency: "USD" }],
    [{ ...first, payment_id: "pay_wrong" }],
    [{ ...first, amount: 999 }],
    [{ ...first, status: "failed" }],
    [first, { ...failed, status: "pending", amount: 29382 }],
  ]) {
    await assert.rejects(
      adjustments(async () => ({ items }), p),
      /verified/,
    );
  }
});
