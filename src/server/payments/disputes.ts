import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { transaction } from "../database/pool";
import { verifiedDispute } from "./adjustments.js";
import { recordAdjustments } from "./ledger";

type Page = {
  entity: string;
  has_more: boolean;
  count?: number | string;
  items?: { id: string; payment_id: string }[];
};

// Signed webhooks are the fast path. A separate provider read catches missed events.
// Keep evidence, notes and customer data out of both the ledger and the logs.
export async function scanDisputes(
  pool: Pool,
  api: (path: string) => Promise<unknown>,
  signal?: AbortSignal,
) {
  const lease = randomUUID();
  const claimed = await pool.query(
    `INSERT INTO object_store(store,key,value)
     VALUES('payment-operations','disputes-test',$1)
     ON CONFLICT(store,key) DO UPDATE SET value=excluded.value,updated_at=now()
     WHERE object_store.updated_at<=now()-CASE WHEN object_store.value='ok' THEN interval '15 minutes' ELSE interval '2 minutes' END`,
    [lease],
  );
  if (!claimed.rowCount) return "skipped";
  const seen = new Set<string>();
  let errors = 0;
  let state = "failed";
  try {
    for (let page = 0; page < 5; page++) {
      signal?.throwIfAborted();
      const result = (await api(
        "disputes?count=100&skip=" + seen.size,
      )) as Page;
      // The empty Razorpay test collection may omit both items and count.
      const items =
        result?.items === undefined &&
        result?.count === undefined &&
        result?.has_more === false
          ? []
          : result?.items;
      if (
        result?.entity !== "collection" ||
        typeof result.has_more !== "boolean" ||
        !Array.isArray(items) ||
        items.length > 100 ||
        (result.has_more && !items.length) ||
        (result.count !== undefined &&
          String(result.count) !== String(items.length))
      )
        throw Error("Incomplete dispute page.");
      for (const d of items) {
        signal?.throwIfAborted();
        if (
          !d ||
          typeof d.id !== "string" ||
          !/^disp_[A-Za-z0-9]{1,80}$/.test(d.id) ||
          typeof d.payment_id !== "string" ||
          !/^pay_[A-Za-z0-9]{1,80}$/.test(d.payment_id) ||
          seen.has(d.id)
        )
          throw Error("Invalid dispute page.");
        seen.add(d.id);
        try {
          await transaction(pool, async (client) => {
            const { rows } = await client.query(
              `SELECT p.order_id,p.provider_payment_id AS id,p.amount,p.currency,p.refunded_amount
               FROM payments p JOIN orders o ON o.id=p.order_id
               WHERE p.provider_payment_id=$1 AND o.mode='test' AND p.status IN ('captured','refunded')
                 AND o.amount=p.amount AND o.currency=p.currency FOR UPDATE OF o`,
              [d.payment_id],
            );
            const payment = rows[0];
            if (!payment) throw Error("Unmatched dispute.");
            const dispute = verifiedDispute(d, payment, d.id);
            await recordAdjustments(
              client,
              payment.order_id,
              payment.id,
              payment.refunded_amount,
              { dispute },
            );
          });
        } catch {
          errors++;
        }
      }
      if (!result.has_more) {
        if (errors) throw Error("Dispute review required.");
        state = "ok";
        return state;
      }
    }
    throw Error("Dispute report exceeds scan limit.");
  } finally {
    await pool.query(
      `UPDATE object_store SET value=$2,updated_at=now() WHERE store='payment-operations' AND key='disputes-test' AND value=$1`,
      [lease, state],
    );
  }
}
