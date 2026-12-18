import { scanDisputes } from "../../src/server/payments/disputes";
import { deliveryHeld } from "../../src/server/delivery/jobs";
import { enqueueWebhook } from "../../src/server/payments/inbox";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash, randomUUID } from "node:crypto";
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
    await t.test(
      "missed disputes are verified, leased and escalated without changing payment totals",
      async (context) => {
        const expire = () =>
          pool.query(
            "UPDATE object_store SET updated_at=now()-interval '21 minutes' WHERE store='payment-operations' AND key='disputes-test'",
          );
        const collection = { entity: "collection", has_more: false };
        const scan = async (items: unknown[]) => {
          await expire();
          return scanDisputes(pool, async () => ({
            ...collection,
            count: String(items.length),
            items,
          }));
        };
        const d = {
          id: "disp_test",
          payment_id: p.id,
          amount: 100,
          currency: "INR",
          status: "action_required",
          respond_by: 1800000000,
        };
        const results = await Promise.all(
          [1, 2].map(() => scanDisputes(pool, async () => collection)),
        );
        assert.deepEqual(results.sort(), ["ok", "skipped"]);
        await assert.rejects(scan([{ ...d, payment_id: "pay_unmatched" }]));
        assert((await issues(pool)).some((x) => x.issue === "Dispute scan"));
        await assert.rejects(scan([{ ...d, amount: 20001 }]));
        await assert.rejects(scan([{ ...d, currency: "USD" }]));
        await assert.rejects(scan([d, d]));
        await scan([d]);
        assert(
          (await issues(pool)).some(
            (x) =>
              x.reference === d.id &&
              x.issue === "Dispute · action_required" &&
              x.due,
          ),
        );
        await scan([{ ...d, status: "under_review" }]);
        await scan([{ ...d, status: "won" }]);
        await scan([d]);
        assert(
          !(await issues(pool)).some(
            (x) => x.reference === d.id || x.issue === "Dispute scan",
          ),
        );
        assert.equal(
          (
            await pool.query(
              "SELECT refunded_amount FROM payments WHERE provider_payment_id=$1",
              [p.id],
            )
          ).rows[0].refunded_amount,
          10000,
        );
        await expire();
        assert((await issues(pool)).some((x) => x.issue === "Dispute scan"));
        await scan([{ ...d, id: "disp_other", status: "lost" }]);
        assert((await issues(pool)).some((x) => x.issue === "Dispute · lost"));
        await context.test(
          "late dispute updates do not reopen closed cases or release a lost chargeback",
          async () => {
            const lost = { ...d, id: "disp_other" };
            const closed = { ...d, id: "disp_closed", status: "closed" };
            await scan([lost, closed]);
            await scan([
              { ...lost, status: "under_review" },
              { ...closed, status: "open" },
            ]);
            const current = await issues(pool);
            assert(
              current.some(
                (x) => x.reference === lost.id && x.issue === "Dispute · lost",
              ),
            );
            assert(!current.some((x) => x.reference === closed.id));
            await assert.rejects(
              reviewRefund(pool, userId, {
                ...ticket,
                item: "",
                paise: "1",
                ticket: "afterLoss",
              }),
            );
            const payment = await pool.query(
              "SELECT status,refunded_amount FROM payments WHERE provider_payment_id=$1",
              [p.id],
            );
            assert.deepEqual(payment.rows, [
              { status: "captured", refunded_amount: 10000 },
            ]);
          },
        );
      },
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
      "missing, unsettled and mismatched credits stay visible until a complete report arrives",
      async () => {
        const report = async (items: unknown[]) =>
          reconcileSettlement(pool, "test", date, async () => ({
            items,
            count: items.length,
          }));
        const warnings = async () =>
          (await issues(pool))
            .filter(
              (x) => x.reference === p.id && x.issue.startsWith("Settlement"),
            )
            .map((x) => x.issue);
        await report([]);
        assert.deepEqual(await warnings(), ["Settlement · missing_on_recheck"]);
        await report([{ ...entry, settled: false, settlement_id: null }]);
        assert.deepEqual(await warnings(), ["Settlement · unsettled"]);
        await report([{ ...entry, order_id: "order_wrong" }]);
        assert.deepEqual(await warnings(), ["Settlement · payment_mismatch"]);
        await report([entry]);
        assert.deepEqual(await warnings(), []);
      },
    );
    await t.test(
      "truncated settlement pages preserve the last verified report",
      async () => {
        for (const page of [
          { items: [], count: 1 },
          { items: [], has_more: true },
        ]) {
          await assert.rejects(
            reconcileSettlement(pool, "test", date, async () => page),
          );
        }
        assert.equal(
          (
            await pool.query(
              "SELECT issue FROM settlement_entries WHERE mode='test' AND day=$1 AND entity_id=$2",
              [date, p.id],
            )
          ).rows[0].issue,
          null,
        );
      },
    );
    await t.test(
      "historical test refunds require both the exact audit proof and a matched settlement",
      async () => {
        const hash = (v: string) =>
          createHash("sha256").update(v).digest("hex");
        const flagged = async () =>
          (await issues(pool)).some((x) => x.reference === r.id);
        await pool.query(
          "UPDATE payment_refunds SET review_id=NULL WHERE id=$1",
          [r.id],
        );
        const refund = {
          ...entry,
          entity_id: r.id,
          type: "refund",
          credit: 0,
          debit: r.amount,
          amount: r.amount,
          fee: 0,
          payment_id: p.id,
        };
        const report = async (settlement_id: string) =>
          reconcileSettlement(pool, "test", date, async () => ({
            items: [entry, { ...refund, settlement_id }],
          }));
        await report(entry.settlement_id);
        assert(await flagged());
        await pool.query(
          "INSERT INTO object_store(store,key,value) VALUES('staging-recovery-017',$1,$2)",
          [
            "refund/" + hash(r.id),
            hash([p.id, r.amount, entry.settlement_id].join("/")),
          ],
        );
        assert(!(await flagged()));
        await report("setl_changed");
        assert(await flagged());
        await pool.query(
          "UPDATE payment_refunds SET review_id=$2 WHERE id=$1",
          [r.id, review],
        );
      },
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
    await t.test(
      "late capture suppresses stale failure notices and simultaneous workers send once",
      async (context) => {
        const order = {
          ...record,
          mode: "live",
          orderId: record.orderId + "Notice",
          receipt: record.receipt + "n",
        };
        const payment = { ...p, id: p.id + "Notice" };
        await hooks.onReconciled(order, {
          status: "failed",
          payment: { ...payment, status: "failed" },
        });
        await hooks.onReconciled(order, {
          status: "pending",
          payment: { ...payment, status: "authorized" },
        });
        const result = await hooks.onReconciled(order, {
          status: "paid",
          payment,
        });
        assert(result && "id" in result);
        await hooks.onReconciled(order, { status: "paid", payment });
        const sent: {
          to: string;
          subject: string;
          text: string;
          key: string;
        }[] = [];
        const run = () =>
          sendNotice(
            pool,
            async (message, key) => {
              sent.push({ ...message, key });
              return { id: "fixture-accepted" };
            },
            "https://example.invalid",
            ac.signal,
          );
        await Promise.all(Array.from({ length: 6 }, run));
        assert.equal(sent.length, 1);
        assert.equal(sent[0].to, record.details.email);
        assert.match(sent[0].subject, /Payment confirmed/);
        assert(sent[0].text.includes(order.orderId));
        assert(sent[0].text.includes("INR 200.00"));
        const notices = await pool.query(
          "SELECT kind,state FROM payment_notices WHERE order_id=$1 ORDER BY kind",
          [result.id],
        );
        assert.deepEqual(notices.rows, [
          { kind: "failed", state: "superseded" },
          { kind: "paid", state: "accepted" },
          { kind: "pending", state: "superseded" },
        ]);
        await context.test(
          "a rate-limited refund email reuses its key and never announces a failed refund as successful",
          async () => {
            const refund = {
              ...r,
              receipt: null,
              id: r.id + "Notice",
              status: "failed",
            };
            await hooks.onReconciled(order, {
              status: "paid",
              payment,
              refunds: [refund],
            });
            const keys: string[] = [];
            const subjects: string[] = [];
            for (let i = 0; i < 3; i++) {
              await sendNotice(
                pool,
                async (message, key) => {
                  keys.push(key);
                  subjects.push(message.subject);
                  if (keys.length === 1)
                    throw Object.assign(Error("rate limited"), { status: 429 });
                  return { id: "refund-accepted" };
                },
                "https://example.invalid",
                ac.signal,
              );
              if (i === 0)
                await pool.query(
                  "UPDATE payment_notices SET available_at=now() WHERE order_id=$1 AND kind='refund_failed' AND state='queued'",
                  [result.id],
                );
            }
            assert.equal(keys.length, 2);
            assert.equal(keys[0], keys[1]);
            assert(
              subjects.every((subject) =>
                subject.includes("could not be completed"),
              ),
            );
            assert(
              (await issues(pool)).some(
                (x) =>
                  x.reference === refund.id && x.issue === "Refund · failed",
              ),
            );
          },
        );
      },
    );
  } finally {
    await pool.end();
  }
});
