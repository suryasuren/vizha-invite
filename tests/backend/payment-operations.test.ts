import { deliveryHeld } from "../../src/server/delivery/jobs";
import { enqueueWebhook } from "../../src/server/payments/inbox";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import {
  commerceHooks,
  purchaseHistory,
} from "../../src/server/commerce/orders";
import { reviewRefund, issues } from "../../src/server/payments/reviews";
import {
  dailySettlement,
  reconcileSettlement,
  reconcileDue,
} from "../../src/server/payments/recovery";
import { sendNotice } from "../../src/server/payments/notices";
import { requirePurchasedInvitation } from "../../src/server/delivery/download";
import { responseSchemas } from "../../src/server/api/contracts.js";

test("manual refund decisions, reconciliation, settlement and customer protections", async (t) => {
  const config = backendConfig();
  assert(config.local && process.env.VIZHA_BACKEND_TEST === "true");
  assert.equal(new URL(config.databaseURL).pathname, "/" + testDatabaseName());
  const pool = createPool(config);
  const userId = randomUUID(),
    suffix = userId.replaceAll("-", "");
  const record = {
    userId,
    orderId: "order_" + suffix,
    mode: "test",
    receipt: suffix,
    currency: "INR",
    details: { email: "fixture@example.invalid" },
    totals: { total: 20000, tax: 0, subtotal: 20000, discount: 0 },
    items: [1, 2].map((n) => ({
      id: "item" + n,
      name: "Invitation " + n,
      design: 1,
      unitAmount: 10000,
    })),
  };
  const p = {
    id: "pay_" + suffix,
    currency: "INR",
    amount: 20000,
    status: "captured",
    amount_refunded: 0,
  };
  const hooks = commerceHooks(pool);
  try {
    await pool.query(
      'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
      [userId, "Fixture", userId + "@example.invalid"],
    );
    const paid = await hooks.onReconciled(record, {
      status: "paid",
      payment: p,
    });
    assert(paid && "id" in paid);
    const item = (
      await pool.query(
        "SELECT id FROM order_items WHERE order_id=$1 ORDER BY source_item_id",
        [paid.id],
      )
    ).rows;
    const ticket = {
      payment: p.id,
      ticket: "ticketA",
      reason: "design",
      paise: "10000",
      item: item[0].id,
    };
    const review = await reviewRefund(pool, userId, ticket);
    await assert.rejects(reviewRefund(pool, userId, ticket));
    const attempts = await Promise.allSettled(
      [1, 2].map(() =>
        reviewRefund(pool, userId, { id: review, decision: "approved" }),
      ),
    );
    assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);
    await assert.rejects(
      reviewRefund(pool, userId, { ...ticket, ticket: "ticketB" }),
    );
    const r = {
      id: "rfnd_" + suffix,
      receipt: review,
      amount: 10000,
      status: "pending",
      created: 1700000000,
      bank: null,
    };
    await hooks.onReconciled(record, {
      status: "paid",
      payment: p,
      refunds: [r],
    });
    assert.deepEqual(
      (
        await pool.query(
          `SELECT ${deliveryHeld} AS held FROM order_items i WHERE order_id=$1 ORDER BY source_item_id`,
          [paid.id],
        )
      ).rows,
      [{ held: true }, { held: false }],
    );
    await enqueueWebhook(
      pool,
      {
        eventId: suffix,
        resourceId: r.id,
        paymentId: p.id,
        orderId: null,
        type: "refund.created",
        requiresRecord: true,
      },
      Buffer.from("signed-verified-fixture"),
      config,
    );
    const reference = await pool.query(
      "SELECT resource_id,provider_order_id FROM payment_webhook_inbox WHERE event_id=$1",
      [suffix],
    );
    assert.deepEqual(reference.rows, [
      { resource_id: r.id, provider_order_id: record.orderId },
    ]);
    await pool.query("DELETE FROM payment_webhook_inbox WHERE event_id=$1", [
      suffix,
    ]);
    const processed = { ...r, status: "processed", bank: "123456789" };
    const state = {
      status: "paid",
      payment: { ...p, amount_refunded: 10000 },
      refunds: [processed],
    };
    await Promise.all([
      hooks.onReconciled(record, state),
      hooks.onReconciled(record, state),
    ]);
    await hooks.onReconciled(record, { status: "failed" });
    const history = await purchaseHistory(pool, userId);
    assert(
      responseSchemas.orders.safeParse(JSON.parse(JSON.stringify(history)))
        .success,
    );
    assert.equal(history.orders[0].status, "paid");
    assert.equal(history.orders[0].refunds.length, 1);
    assert.equal(history.orders[0].refunds[0].status, "processed");
    assert.equal(history.orders[0].payments[0].refundedAmount, 10000);
    await assert.rejects(
      hooks.onReconciled(record, {
        ...state,
        payment: { ...p, id: "pay_duplicate" },
      }),
    );
    await assert.rejects(
      hooks.onReconciled(record, {
        ...state,
        refunds: [{ ...processed, amount: 500 }],
      }),
    );
    const failed = {
      ...r,
      id: "rfnd_failure",
      receipt: null,
      status: "failed",
    };
    await hooks.onReconciled(record, {
      ...state,
      refunds: [processed, failed],
      dispute: {
        id: "disp_test",
        amount: 100,
        status: "open",
        respondBy: 1800000000,
      },
    });
    assert((await issues(pool)).some((x) => x.reference === failed.id));
    await assert.rejects(
      reviewRefund(pool, userId, { ...ticket, item: "", ticket: "ticketC" }),
    );
    assert.equal(
      (
        await pool.query(
          "SELECT count(*) FROM payment_notices WHERE order_id=$1",
          [paid.id],
        )
      ).rows[0].count,
      "0",
    );
    const ac = new AbortController();
    await pool.query(
      "UPDATE orders SET check_after=now()-interval '100 days' WHERE id=$1",
      [paid.id],
    );
    let calls = 0;
    await Promise.all(
      [1, 2].map(() =>
        reconcileDue(
          pool,
          "test",
          async (order) => {
            if (order === record.orderId) calls++;
          },
          ac.signal,
        ),
      ),
    );
    assert.equal(calls, 1);
    const entry = {
      entity_id: p.id,
      type: "payment",
      credit: 19900,
      debit: 0,
      fee: 100,
      amount: 20000,
      currency: "INR",
      settled: true,
      settlement_id: "setl_example",
      order_id: record.orderId,
    };
    await dailySettlement(pool, "test", async () => ({ items: [] }));
    const date = "2026-08-01";
    await reconcileSettlement(pool, "test", date, async () => ({
      items: [{ ...entry, credit: 100 }],
    }));
    assert(
      (await issues(pool)).some(
        (x) => x.reference === p.id && x.issue.includes("net_credit"),
      ),
    );
    await reconcileSettlement(pool, "test", date, async () => ({
      items: [entry],
    }));
    assert(
      !(await issues(pool)).some(
        (x) => x.reference === p.id && x.issue.includes("Settlement"),
      ),
    );
    await assert.rejects(
      reconcileSettlement(pool, "test", date, async () => ({
        items: [entry, entry],
      })),
    );
    await t.test(
      "only the refunded line loses access and uncertain email sends are fenced",
      async () => {
        // Synthetic live-mode rows in the disposable database, no live credentials or transport.
        await pool.query("UPDATE orders SET mode='live' WHERE id=$1", [
          paid.id,
        ]);
        await hooks.onReconciled({ ...record, mode: "live" }, state);
        await assert.rejects(
          requirePurchasedInvitation(pool, userId, item[0].id),
        );
        await requirePurchasedInvitation(pool, userId, item[1].id);
        const jobs = (
          await pool.query(
            "SELECT j.state FROM delivery_jobs j JOIN order_items i ON i.id=j.order_item_id WHERE i.order_id=$1 ORDER BY i.source_item_id",
            [paid.id],
          )
        ).rows;
        assert.deepEqual(
          jobs.map((j) => j.state),
          ["cancelled", "queued"],
        );
        await pool.query(
          "UPDATE payment_notices SET state='superseded' WHERE order_id<>$1",
          [paid.id],
        );
        let sends = 0;
        const send = async () => {
          sends++;
          throw Error("lost acknowledgement");
        };
        for (let i = 0; i < 2; i++)
          await sendNotice(pool, send, "https://example.invalid", ac.signal);
        assert.equal(sends, 1);
        assert.equal(
          (
            await pool.query(
              "SELECT state FROM payment_notices WHERE order_id=$1",
              [paid.id],
            )
          ).rows[0].state,
          "uncertain",
        );
      },
    );
  } finally {
    await pool.end();
  }
});
