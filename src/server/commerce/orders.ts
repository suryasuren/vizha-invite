import {
  notice,
  recordAdjustments,
  type Adjustments,
} from "../payments/ledger";
import type { Pool } from "pg";
import { transaction } from "../database/pool";
import { stagingDeliveryRecipient } from "../delivery/staging";
import { BackendError, type BackendConfig } from "../environment";
import { visibleInOrderHistory } from "./order-history";
import { recordFinancials } from "./financials";
import { deliveryOutcomeJoin } from "../delivery/outcomes";
import { syncDeliveryJobs } from "../delivery/jobs";
type OrderRecord = {
  userId?: string;
  orderId: string;
  receipt: string;
  mode: string;
  currency: string;
  totals: { subtotal: number; discount: number; tax: number; total: number };
  details: unknown;
  coupon?: string;
  items: { id: string; design: number; name: string }[];
};
type ProviderPayment = {
  id: string;
  amount: number;
  currency: string;
  method?: string;
  status: string;
  amount_refunded?: number;
  created_at?: number;
};
export function commerceHooks(
  pool: Pool,
  backend?: BackendConfig,
  env: NodeJS.ProcessEnv = process.env,
) {
  const testRecipient = backend ? stagingDeliveryRecipient(backend, env) : null;
  async function onOrder(record: OrderRecord) {
    if (!record.userId) return;
    await transaction(pool, async (client) => {
      const result = await client.query(
        `INSERT INTO orders(user_id,provider_order_id,receipt,mode,currency,subtotal,discount,tax,amount,billing_snapshot,coupon)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11) ON CONFLICT(provider_order_id) DO NOTHING RETURNING id`,
        [
          record.userId,
          record.orderId,
          record.receipt,
          record.mode,
          record.currency,
          record.totals.subtotal,
          record.totals.discount,
          record.totals.tax,
          record.totals.total,
          JSON.stringify(record.details),
          record.coupon || null,
        ],
      );
      if (!result.rowCount) {
        const existing = await client.query(
          "SELECT id,user_id,amount,currency FROM orders WHERE provider_order_id=$1",
          [record.orderId],
        );
        if (
          existing.rows[0]?.user_id !== record.userId ||
          existing.rows[0]?.amount !== record.totals.total ||
          existing.rows[0]?.currency !== record.currency
        )
          throw new BackendError("Order identity mismatch.", 409);
        await recordFinancials(client, existing.rows[0].id);
        return;
      }
      for (const item of record.items)
        await client.query(
          "INSERT INTO order_items(order_id,source_item_id,product_id,product_name,snapshot) VALUES($1,$2,$3,$4,$5::jsonb)",
          [
            result.rows[0].id,
            item.id,
            item.design,
            item.name,
            JSON.stringify(item),
          ],
        );
      await recordFinancials(client, result.rows[0].id);
    });
  }
  async function onReconciled(
    record: OrderRecord,
    state: { status: string; payment?: ProviderPayment } & Adjustments,
  ) {
    if (!record.userId) return;
    await onOrder(record);
    return transaction(pool, async (client) => {
      const { rows } = await client.query(
        "SELECT id,status,amount,currency,created_at,mode,to_jsonb(orders) ? 'check_after' AS ledger FROM orders WHERE provider_order_id=$1 AND user_id=$2 FOR UPDATE",
        [record.orderId, record.userId],
      );
      const order = rows[0];
      if (!order) throw new BackendError("Order is unavailable.");
      const p = state.payment;
      if (p && (p.amount !== order.amount || p.currency !== order.currency))
        throw new BackendError("Payment amount or currency mismatch.", 409);
      if (state.status === "paid" && (!p || p.status !== "captured"))
        throw new BackendError("A captured payment is required.", 409);
      if (
        state.status === "refunded" &&
        (!p ||
          !p.amount_refunded ||
          !["captured", "refunded"].includes(p.status))
      )
        throw new BackendError("A verified refund is required.", 409);
      if (order.mode !== record.mode)
        throw new BackendError("Payment environment mismatch.", 409);
      for (const reversal of state.reversals ?? []) {
        const saved = await client.query(
          `INSERT INTO payments(order_id,provider_payment_id,amount,currency,method,status)
          VALUES($1,$2,$3,$4,'unknown','failed') ON CONFLICT(provider_payment_id) DO UPDATE SET status='failed'
          WHERE payments.order_id=excluded.order_id AND payments.status IN ('authorized','failed')`,
          [order.id, reversal.paymentId, order.amount, order.currency],
        );
        if (!saved.rowCount || !order.ledger)
          throw new BackendError("Reversal needs verification.", 409);
        await recordAdjustments(
          client,
          order.id,
          reversal.paymentId,
          order.amount,
          { refunds: reversal.refunds },
        );
      }
      const final = state.status === "paid" || state.status === "refunded";
      let status = final
        ? p?.amount_refunded === order.amount
          ? "refunded"
          : "paid"
        : state.status;
      let refundedAmount = 0;
      if (final) {
        const other = await client.query(
          "SELECT 1 FROM payments WHERE order_id=$1 AND provider_payment_id<>$2 AND status IN ('captured','refunded')",
          [order.id, p!.id],
        );
        if (other.rowCount)
          throw new BackendError(
            "Another payment is recorded. Review required.",
            409,
          );
      }
      if (p && (final || ["authorized", "failed"].includes(p.status))) {
        const method =
          typeof p.method === "string" && /^[a-z_]{1,40}$/.test(p.method)
            ? p.method
            : "unknown";
        const refunded = p.amount_refunded || 0;
        const paymentResult = await client.query(
          `INSERT INTO payments(order_id,provider_payment_id,amount,currency,method,status,refunded_amount,provider_created_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(provider_payment_id) DO UPDATE SET
     status=CASE WHEN payments.refunded_amount=payments.amount THEN 'refunded' WHEN payments.status IN ('captured','refunded') AND excluded.status NOT IN ('captured','refunded') THEN payments.status ELSE excluded.status END,
     refunded_amount=greatest(payments.refunded_amount,excluded.refunded_amount),verified_at=now()
     WHERE payments.order_id=excluded.order_id RETURNING refunded_amount`,
          [
            order.id,
            p.id,
            p.amount,
            p.currency,
            method,
            final
              ? status === "refunded"
                ? "refunded"
                : "captured"
              : p.status,
            refunded,
            p.created_at ? new Date(p.created_at * 1000) : null,
          ],
        );
        if (!paymentResult.rowCount)
          throw new BackendError("Payment belongs to a different order.", 409);
        refundedAmount = paymentResult.rows[0].refunded_amount;
        if (refundedAmount === order.amount) status = "refunded";
        if (order.ledger && final)
          await recordAdjustments(
            client,
            order.id,
            p.id,
            refundedAmount,
            state,
          );
      }
      const settled = await client.query(
        `UPDATE orders SET status=CASE WHEN status='refunded' AND NOT ($2='paid' AND $3::integer>0 AND $3<amount) THEN status WHEN status='pending' AND $2='created' THEN status WHEN status='paid' AND $2 NOT IN ('paid','refunded') THEN status ELSE $2 END,
    paid_at=CASE WHEN $2 IN ('paid','refunded') THEN coalesce(paid_at,now()) ELSE paid_at END,updated_at=now() WHERE id=$1
    RETURNING status,paid_at`,
        [order.id, status, refundedAmount],
      );
      const committed = settled.rows[0].status;
      if (
        order.ledger &&
        ((committed !== order.status &&
          ["pending", "failed"].includes(committed)) ||
          state.refunds?.some((r) => r.status === "pending"))
      ) {
        await client.query(
          "UPDATE orders SET check_after=now()+interval '1 minute' WHERE id=$1 AND (check_after IS NULL OR check_after>now()+interval '2 minutes')",
          [order.id],
        );
      }
      if (
        order.ledger &&
        committed !== order.status &&
        committed !== "created" &&
        committed !== "refunded" &&
        !(committed === "failed" && state.reversals?.length)
      ) {
        await notice(
          client,
          order.id,
          committed,
          p?.id ?? record.orderId,
          order.amount,
        );
      }
      if (final) {
        // Never backfill an old test purchase on a status poll or webhook replay.
        await syncDeliveryJobs(
          client,
          order.id,
          order.ledger,
          !["paid", "refunded"].includes(order.status) && committed === "paid"
            ? testRecipient
            : null,
        );
        const cart = (
          await client.query(
            "SELECT id FROM carts WHERE user_id=$1 FOR UPDATE",
            [record.userId],
          )
        ).rows[0];
        if (cart) {
          const removed = await client.query(
            `DELETE FROM cart_items c USING order_items i
             WHERE c.cart_id=$1 AND i.order_id=$2 AND c.item_id=i.source_item_id
               AND c.product_id=i.product_id AND c.updated_at <= $3
               AND c.snapshot->>'language'=i.snapshot->>'language'
               AND c.snapshot->>'origin'=i.snapshot->>'origin'
               AND (i.snapshot->>'origin'<>'video' OR (
                 c.snapshot->>'videoId'=i.snapshot->>'videoId'
                 AND c.snapshot->'fields'=i.snapshot->'fields'
                 AND coalesce(c.snapshot->>'fontStyle','template')=i.snapshot->>'fontStyle'))
               AND coalesce(c.snapshot->'basic','null'::jsonb)=coalesce(i.snapshot->'basic','null'::jsonb)
               AND coalesce(c.snapshot->'document','null'::jsonb)=coalesce(i.snapshot->'document','null'::jsonb)`,
            [cart.id, order.id, order.created_at],
          );
          if (removed.rowCount)
            await client.query(
              "UPDATE carts SET revision=revision+1,updated_at=now() WHERE id=$1",
              [cart.id],
            );
        }
        return {
          status: settled.rows[0].status as string,
          id: order.id as string,
          paidAt: settled.rows[0].paid_at as Date,
          itemCount: record.items.length,
          ...(refundedAmount ? { refundedAmount } : {}),
        };
      }
      return { status: committed as string, refundedAmount };
    });
  }
  return { onOrder, onReconciled };
}
export async function checkoutRecoveryOrder(pool: Pool, userId: string) {
  const { rows } = await pool.query(
    `WITH current_items AS (
       SELECT i.* FROM cart_items i JOIN carts c ON c.id=i.cart_id WHERE c.user_id=$1
     )
     SELECT o.provider_order_id FROM orders o
     WHERE o.user_id=$1 AND o.mode='test' AND o.status IN ('created','pending','failed')
       AND EXISTS(SELECT 1 FROM current_items)
       AND (SELECT count(*) FROM order_items i WHERE i.order_id=o.id)=(SELECT count(*) FROM current_items)
       AND NOT EXISTS(
         SELECT 1 FROM order_items i WHERE i.order_id=o.id AND NOT EXISTS(
           SELECT 1 FROM current_items c WHERE c.item_id=i.source_item_id AND c.product_id=i.product_id
             AND c.snapshot->>'language'=i.snapshot->>'language'
             AND c.snapshot->>'origin'=i.snapshot->>'origin'
             AND (i.snapshot->>'origin'<>'video' OR (
               c.snapshot->>'videoId'=i.snapshot->>'videoId'
               AND c.snapshot->'fields'=i.snapshot->'fields'
               AND coalesce(c.snapshot->>'fontStyle','template')=i.snapshot->>'fontStyle'))
             AND coalesce(c.snapshot->'basic','null'::jsonb)=coalesce(i.snapshot->'basic','null'::jsonb)
             AND coalesce(c.snapshot->'document','null'::jsonb)=coalesce(i.snapshot->'document','null'::jsonb)
         )
       )
     ORDER BY o.created_at DESC,o.id DESC LIMIT 1`,
    [userId],
  );
  return rows[0]?.provider_order_id ?? null;
}

export async function purchaseHistory(
  pool: Pool,
  userId: string,
  page = 1,
  { status = "all", q = "" } = {},
) {
  const ledger = (
    await pool.query(
      "SELECT to_regclass('public.payment_refunds') IS NOT NULL AS ready",
    )
  ).rows[0].ready;
  // Count the same search results across tabs, even when the selected page is empty.
  const { rows } = await pool.query(
    `WITH matches AS (
      SELECT o.id, o.created_at, o.status FROM orders o
      WHERE o.user_id=$1 AND ${visibleInOrderHistory}
        AND ($3='' OR strpos(lower(o.provider_order_id),lower($3))>0
        OR EXISTS (SELECT 1 FROM order_items i WHERE i.order_id=o.id
          AND strpos(lower(i.product_name),lower($3))>0))
    ), totals AS (
      SELECT jsonb_build_object(
        'all',count(*), 'paid',count(*) FILTER (WHERE status='paid'),
        'failed',count(*) FILTER (WHERE status='failed'),
        'cancelled',count(*) FILTER (WHERE status='cancelled')
      ) AS counts FROM matches
    ), selected AS (
      SELECT id FROM matches WHERE $4='all' OR status=$4
      ORDER BY created_at DESC,id DESC LIMIT 21 OFFSET $2
    )
    SELECT totals.counts, ${
      ledger
        ? `coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'amount',r.amount,'status',r.status,'bank',r.bank) ORDER BY r.created DESC)
      FROM (SELECT f.id,f.amount,f.status,f.bank_reference AS bank,f.initiated_at AS created FROM payment_refunds f JOIN payments p ON p.provider_payment_id=f.payment_id WHERE p.order_id=o.id
      UNION ALL SELECT v.id::text,v.amount,coalesce(v.decision,'requested'),null,v.requested_at FROM refund_reviews v WHERE v.order_id=o.id AND NOT EXISTS (SELECT 1 FROM payment_refunds f WHERE f.review_id=v.id)) r),'[]'::jsonb) AS refunds,`
        : ""
    } o.id,o.provider_order_id AS "orderId",o.mode,o.status,o.currency,o.amount,o.subtotal,o.discount,o.tax,o.created_at AS "createdAt",o.paid_at AS "paidAt",
  coalesce((SELECT jsonb_agg(jsonb_build_object('paymentId',p.provider_payment_id,'method',p.method,'amount',p.amount,'status',p.status,'refundedAmount',p.refunded_amount,'verifiedAt',p.verified_at) ORDER BY p.verified_at DESC) FROM payments p WHERE p.order_id=o.id),'[]'::jsonb) AS payments,
  coalesce((SELECT jsonb_agg(jsonb_build_object('name',i.product_name,'productId',i.product_id)
      || CASE WHEN o.mode='test' AND o.status IN ('paid','refunded') AND i.snapshot->>'origin' IN ('video','studio','basic')
         THEN jsonb_build_object(CASE WHEN i.snapshot->>'origin'='video' THEN 'videoDelivery' ELSE 'cardDelivery' END,
           coalesce(receipt.value,j.state,'not_queued'))
         ELSE '{}'::jsonb END) FROM order_items i ${deliveryOutcomeJoin} WHERE i.order_id=o.id),'[]'::jsonb) AS items
  FROM totals LEFT JOIN selected ON true LEFT JOIN orders o ON o.id=selected.id
  ORDER BY o.created_at DESC,o.id DESC`,
    [userId, (page - 1) * 20, q, status],
  );
  const counts = rows[0].counts;
  const orders = rows[0].id ? rows.slice(0, 20) : [];
  for (const order of orders) delete order.counts;
  return { orders, counts, page, hasMore: rows.length > 20 };
}
