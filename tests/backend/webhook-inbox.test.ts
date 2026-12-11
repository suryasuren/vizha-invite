import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID, createHmac } from "node:crypto";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { authenticateWebhook } from "../../src/server/payments/webhook.js";
import {
  enqueueWebhook,
  claimWebhook,
  finishWebhook,
  processWebhookBatch,
  webhookInboxStatus,
} from "../../src/server/payments/inbox";
import { observed } from "../../src/server/observability.js";
import { handlePaymentWebhook } from "../../src/server/payments/webhook-http";

const webhookIngress = observed("payments.webhook", handlePaymentWebhook);

test("durable webhook inbox rejects forgery and collisions, deduplicates concurrent delivery, and recovers expired workers", async () => {
  const config = backendConfig();
  assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
  assert.equal(new URL(config.databaseURL).pathname, "/" + testDatabaseName());
  for (const max of [0, -1, 1.5, config.poolMax + 1])
    assert.throws(() => createPool(config, false, max), /pool limit/);
  const pool = createPool(config);
  const prefix = randomUUID();
  const raw = Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            order_id: "order_fixture",
            notes: { integration: "vizha-test" },
          },
        },
      },
    }),
  );
  const secret = "local-webhook-inbox-fixture";
  const signature = createHmac("sha256", secret).update(raw).digest("hex");
  const event = authenticateWebhook(raw, signature, prefix, [secret]);
  try {
    for (const wrong of [
      { ...config, databaseId: randomUUID() },
      { ...config, environment: "production" as const },
      { ...config, databaseRole: "vizha_staging_migrations" },
    ])
      await assert.rejects(
        enqueueWebhook(pool, event, raw, wrong),
        /identity mismatch/,
      );
    assert.throws(() =>
      authenticateWebhook(
        Buffer.concat([raw, Buffer.from(" ")]),
        signature,
        prefix,
        [secret],
      ),
    );
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::integer AS n FROM payment_webhook_inbox WHERE event_id=$1",
          [prefix],
        )
      ).rows[0].n,
      0,
    );
    const receipts = await Promise.all(
      Array.from({ length: 8 }, () => enqueueWebhook(pool, event, raw, config)),
    );
    assert(receipts.every((r) => r.received));
    const row = (
      await pool.query(
        "SELECT * FROM payment_webhook_inbox WHERE event_id=$1",
        [prefix],
      )
    ).rows[0];
    assert.equal(row.state, "queued");
    assert.equal(row.attempts, 0);
    assert(!JSON.stringify(row).includes(secret));
    assert(!JSON.stringify(row).includes(signature));
    await assert.rejects(
      enqueueWebhook(
        pool,
        event,
        Buffer.concat([raw, Buffer.from(" ")]),
        config,
      ),
      /identity mismatch/,
    );
    const claims = await Promise.all([claimWebhook(pool), claimWebhook(pool)]);
    const leases = claims.filter((v) => v !== null);
    assert.equal(leases.length, 1);
    const first = leases[0];
    assert.equal(first.eventId, prefix);
    assert.equal(first.attempts, 1);
    await pool.query(
      "UPDATE payment_webhook_inbox SET lease_until=now()-interval '1 second' WHERE event_id=$1",
      [prefix],
    );
    assert.equal(await finishWebhook(pool, first, true), false);
    const retry = await claimWebhook(pool);
    assert(retry);
    assert.notEqual(retry.token, first.token);
    assert.equal(retry.attempts, 2);
    assert.equal(await finishWebhook(pool, first, true), false);
    assert.equal(await finishWebhook(pool, retry, false), true);
    assert.equal(await claimWebhook(pool), null);
    await pool.query(
      "UPDATE payment_webhook_inbox SET available_at=now() WHERE event_id=$1",
      [prefix],
    );
    const final = await claimWebhook(pool);
    assert(final);
    assert.equal(await finishWebhook(pool, final, true), true);
    await enqueueWebhook(pool, event, raw, config);
    assert.equal(await claimWebhook(pool), null);
    assert.equal(
      (
        await pool.query(
          "SELECT state,attempts FROM payment_webhook_inbox WHERE event_id=$1",
          [prefix],
        )
      ).rows[0].state,
      "processed",
    );
  } finally {
    await pool.query("DELETE FROM payment_webhook_inbox WHERE event_id=$1", [
      prefix,
    ]);
    await pool.end();
  }
});

test("webhook worker commits before acknowledgement, bounds retries and preserves interrupted work", async () => {
  const config = backendConfig();
  assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
  assert.equal(new URL(config.databaseURL).pathname, "/" + testDatabaseName());
  const pool = createPool(config),
    prefix = randomUUID();
  const raw = Buffer.from("authenticated fixture bytes");
  const event = {
    eventId: prefix,
    type: "order.paid",
    orderId: "order_fixture",
    requiresRecord: true,
  };
  try {
    await enqueueWebhook(pool, event, raw, config);
    let calls = 0;
    const aborted = new AbortController();
    aborted.abort();
    assert.deepEqual(
      await processWebhookBatch(
        pool,
        async () => {
          calls++;
        },
        aborted.signal,
      ),
      { processed: 0, retried: 0, expired: 0 },
    );
    assert.equal(calls, 0);
    const result = await processWebhookBatch(
      pool,
      async () => {
        calls++;
        throw Error("private provider diagnostics");
      },
      new AbortController().signal,
    );
    assert.deepEqual(result, { processed: 0, retried: 1, expired: 0 });
    assert.equal(calls, 1);
    const row = (
      await pool.query(
        "SELECT * FROM payment_webhook_inbox WHERE event_id=$1",
        [prefix],
      )
    ).rows[0];
    assert.equal(row.state, "queued");
    assert.equal(row.failure_code, "RECONCILIATION_FAILED");
    assert(!JSON.stringify(row).includes("private provider"));
    await pool.query(
      "UPDATE payment_webhook_inbox SET attempts=11,available_at=now() WHERE event_id=$1",
      [prefix],
    );
    await processWebhookBatch(
      pool,
      async () => {
        throw Error("retry exhausted");
      },
      new AbortController().signal,
    );
    assert.equal(
      (
        await pool.query(
          "SELECT state FROM payment_webhook_inbox WHERE event_id=$1",
          [prefix],
        )
      ).rows[0].state,
      "dead",
    );
    assert.equal(await claimWebhook(pool), null);
    const status = await webhookInboxStatus(pool);
    assert(status.some((r) => r.state === "dead" && r.count === 1));
    assert(!JSON.stringify(status).includes(prefix));
    const interrupted = { ...event, eventId: prefix + "_interrupt" };
    await enqueueWebhook(pool, interrupted, raw, config);
    const stop = new AbortController();
    const uncertain = await processWebhookBatch(
      pool,
      async () => {
        stop.abort();
      },
      stop.signal,
    );
    assert.deepEqual(uncertain, { processed: 0, retried: 0, expired: 1 });
    assert.equal(
      (
        await pool.query(
          "SELECT state FROM payment_webhook_inbox WHERE event_id=$1",
          [interrupted.eventId],
        )
      ).rows[0].state,
      "leased",
    );
  } finally {
    await pool.query(
      "DELETE FROM payment_webhook_inbox WHERE event_id=$1 OR event_id=$2",
      [prefix, prefix + "_interrupt"],
    );
    await pool.end();
  }
});

test("native webhook ingress preserves HTTP contracts and never acknowledges unauthenticated or uncommitted events", async () => {
  const config = backendConfig();
  assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
  assert.equal(new URL(config.databaseURL).pathname, "/" + testDatabaseName());
  const pool = createPool(config),
    id = randomUUID();
  const settings = {
    RAZORPAY_MODE: "test",
    RAZORPAY_KEY_ID: "rzp_test_ingress",
    RAZORPAY_KEY_SECRET: "local-ingress-provider",
    PAYMENT_DATA_KEY: "ab".repeat(32),
    PAYMENT_STORE: "local",
    RAZORPAY_WEBHOOK_SECRET: "local-ingress-signature",
  };
  const before = Object.fromEntries(
    Object.keys(settings).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, settings);
  const raw = JSON.stringify({
    event: "order.paid",
    payload: {
      order: {
        entity: {
          id: "order_ingressfixture",
          notes: { integration: "vizha-test" },
        },
      },
    },
  });
  const call = (body: string, valid = true) =>
    webhookIngress(
      new Request(config.origin + "/api/payments/webhook/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-event-id": id,
          "x-razorpay-signature": valid
            ? createHmac("sha256", settings.RAZORPAY_WEBHOOK_SECRET)
                .update(body)
                .digest("hex")
            : "0".repeat(64),
        },
        body,
      }),
    );
  try {
    for (const method of ["GET", "HEAD", "PATCH", "OPTIONS"]) {
      const r = await webhookIngress(
        new Request(config.origin + "/api/payments/webhook/", { method }),
      );
      assert.equal(r.status, method === "OPTIONS" ? 204 : 405);
      assert.equal(await r.text(), "");
      assert.equal(r.headers.get("allow"), "POST, OPTIONS");
    }
    assert.equal((await call(raw, false)).status, 400);
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::integer AS n FROM payment_webhook_inbox WHERE event_id=$1",
          [id],
        )
      ).rows[0].n,
      0,
    );
    const accepted = await call(raw);
    assert.equal(accepted.status, 200);
    assert.deepEqual(await accepted.json(), { received: true });
    assert.match(accepted.headers.get("x-request-id") || "", /^[a-f0-9-]{36}$/);
    assert.match(accepted.headers.get("cache-control") || "", /no-store/);
    assert.equal(
      (
        await pool.query(
          "SELECT state FROM payment_webhook_inbox WHERE event_id=$1",
          [id],
        )
      ).rows[0].state,
      "queued",
    );
    assert.equal((await call(raw)).status, 200);
    assert.equal((await call(raw + " ")).status, 409);
    process.env.APP_ENV = "production";
    assert.equal((await call(raw)).status, 503);
  } finally {
    process.env.APP_ENV = "staging";
    for (const [key, value] of Object.entries(before))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    await pool.query("DELETE FROM payment_webhook_inbox WHERE event_id=$1", [
      id,
    ]);
    await pool.end();
  }
});
