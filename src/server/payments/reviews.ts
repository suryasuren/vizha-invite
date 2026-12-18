import { z } from "zod";
import type { Pool, PoolClient } from "pg";
import { transaction } from "../database/pool";
import { BackendError } from "../environment";
import { notice } from "./ledger";

const request = z.strictObject({
  payment: z.string().regex(/^pay_[A-Za-z0-9]{1,80}$/),
  ticket: z.string().regex(/^[A-Za-z0-9_-]{4,64}$/),
  reason: z.enum(["delivery", "duplicate", "design", "cancellation", "other"]),
  item: z.uuid().or(z.literal("")),
  paise: z
    .string()
    .regex(/^[1-9][0-9]{0,9}$/)
    .transform(Number),
});
const decision = z.strictObject({
  id: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
});
const refuse = () =>
  new BackendError(
    "Review the payment, amount and existing requests before continuing.",
    409,
  );

async function capacity(
  client: PoolClient,
  payment: string,
  amount: number,
  item: string | null,
) {
  // The order lock also serializes verified provider updates and simultaneous approvals.
  const { rows } = await client.query(
    `SELECT o.id,
    (SELECT amount FROM order_item_financials f JOIN order_items i ON i.id=f.order_item_id WHERE i.order_id=o.id AND i.id=$2) AS line
    FROM payments p JOIN orders o ON o.id=p.order_id
    WHERE p.provider_payment_id=$1 AND o.mode='test' AND o.status='paid' AND p.status='captured'
    FOR UPDATE OF o`,
    [payment, item],
  );
  const paid = rows[0];
  if (!paid) throw refuse();
  const reserved = (
    await client.query(
      `SELECT
    (SELECT amount-refunded_amount FROM payments WHERE provider_payment_id=$1 AND status='captured') AS balance,
    coalesce(sum(v.amount) FILTER(WHERE f.id IS NULL AND v.decision='approved'),0) +
    (SELECT coalesce(sum(amount),0) FROM payment_refunds WHERE payment_id=$1 AND status='pending') AS reserved,
    coalesce(sum(v.amount) FILTER(WHERE v.item_id=$2 AND v.decision='approved' AND f.status IS DISTINCT FROM 'failed'),0) AS line_reserved,
    EXISTS(SELECT 1 FROM payment_disputes WHERE payment_id=$1 AND status NOT IN ('won','closed')) AS disputed
    FROM refund_reviews v LEFT JOIN payment_refunds f ON v.id=f.review_id WHERE v.payment_id=$1`,
      [payment, item],
    )
  ).rows[0];
  if (
    reserved.disputed ||
    !reserved.balance ||
    amount > reserved.balance - Number(reserved.reserved) ||
    (item &&
      (!paid.line || amount > paid.line - Number(reserved.line_reserved)))
  )
    throw refuse();
  return paid.id as string;
}

export async function reviewRefund(pool: Pool, actor: string, input: unknown) {
  const action = z.union([request, decision]).safeParse(input);
  if (!action.success) throw refuse();
  const data = action.data;
  return transaction(pool, async (client) => {
    if ("payment" in data) {
      const order = await capacity(
        client,
        data.payment,
        data.paise,
        data.item || null,
      );
      const created = await client.query(
        `INSERT INTO refund_reviews(order_id,payment_id,item_id,amount,ticket,reason,requested_by)
        VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(ticket) DO NOTHING RETURNING id`,
        [
          order,
          data.payment,
          data.item || null,
          data.paise,
          data.ticket,
          data.reason,
          actor,
        ],
      );
      if (!created.rowCount) throw refuse();
      await notice(
        client,
        order,
        "refund_requested",
        created.rows[0].id,
        data.paise,
      );
      return created.rows[0].id as string;
    }
    const review = (
      await client.query(
        "SELECT * FROM refund_reviews WHERE id=$1 AND decision IS NULL",
        [data.id],
      )
    ).rows[0];
    if (!review) throw refuse();
    if (data.decision === "approved")
      await capacity(client, review.payment_id, review.amount, review.item_id);
    const decided = await client.query(
      `UPDATE refund_reviews SET reviewer=$2,decision=$3,decided_at=now()
      WHERE id=$1 AND decision IS NULL`,
      [data.id, actor, data.decision],
    );
    if (!decided.rowCount) throw refuse();
    await notice(
      client,
      review.order_id,
      "refund_" + data.decision,
      data.id,
      review.amount,
    );
    if (data.decision === "approved")
      await client.query("UPDATE orders SET check_after=now() WHERE id=$1", [
        review.order_id,
      ]);
    return data.id;
  });
}

// Only operational references are shown here. Never return billing or provider payloads.
export async function issues(db: Pool | PoolClient) {
  const { rows } = await db.query<{
    issue: string;
    reference: string;
    due: string | null;
  }>(`SELECT * FROM (
    SELECT 'Payment verification' AS issue,provider_order_id AS reference,check_after::text AS due FROM orders
      WHERE check_failures>=3 OR check_after<now()-interval '15 minutes' OR (status='pending' AND created_at<now()-interval '15 minutes')
    UNION ALL SELECT 'Webhook delivery',event_id,received_at::text FROM payment_webhook_inbox WHERE state='dead' OR (state<>'processed' AND received_at<now()-interval '5 minutes')
    UNION ALL SELECT 'Dispute · '||status,id,respond_by::text FROM payment_disputes WHERE status NOT IN ('won','closed')
    UNION ALL SELECT 'Dispute scan',key,updated_at::text FROM object_store
      WHERE store='payment-operations' AND key='disputes-test' AND (value='failed' OR updated_at<now()-CASE WHEN value='ok' THEN interval '20 minutes' ELSE interval '2 minutes' END)
    UNION ALL SELECT 'Refund · '||status,id,updated_at::text FROM payment_refunds f
      WHERE status='failed' OR (status='pending' AND initiated_at<now()-interval '1 day')
      OR (review_id IS NULL AND NOT EXISTS (
        -- A pre-ledger test refund has no review UUID. Require the audited provider
        -- verification AND its still-matching settlement. This never grants approval.
        SELECT 1 FROM payments p JOIN orders o ON o.id=p.order_id
        JOIN settlement_entries e ON e.mode=o.mode AND e.entity_id=f.id
        JOIN object_store a ON a.store='staging-recovery-017'
          AND a.key='refund/'||encode(sha256(convert_to(f.id,'UTF8')),'hex')
          AND a.value=encode(sha256(convert_to(f.payment_id||'/'||f.amount||'/'||e.settlement_id,'UTF8')),'hex')
        WHERE p.provider_payment_id=f.payment_id AND o.mode='test' AND f.status='processed'
          AND f.initiated_at<'2026-12-18T17:47:46Z' AND p.refunded_amount>=f.amount
          AND e.kind='refund' AND e.issue IS NULL AND e.amount=f.amount
      ))
    UNION ALL SELECT 'Approved refund awaiting verification',id::text,decided_at::text FROM refund_reviews v WHERE decision='approved' AND decided_at<now()-interval '1 hour' AND NOT EXISTS(SELECT 1 FROM payment_refunds WHERE review_id=v.id)
    UNION ALL SELECT 'Email · '||kind,reference,created_at::text FROM payment_notices WHERE state='uncertain' OR (state IN ('sending','queued') AND created_at<now()-interval '15 minutes')
    UNION ALL SELECT 'Settlement · '||issue,entity_id,day::text FROM settlement_entries WHERE issue IS NOT NULL
    UNION ALL SELECT 'Missing settlement report',mode,day::text FROM settlement_days WHERE (checked_at IS NULL AND next_check>now()+interval '5 minutes') OR (day>=(now() AT TIME ZONE 'Asia/Kolkata')::date-7 AND checked_at<now()-interval '26 hours')
    UNION ALL SELECT 'Unmatched capture',p.provider_payment_id,o.paid_at::text FROM payments p JOIN orders o ON o.id=p.order_id WHERE o.mode='live' AND p.status IN ('captured','refunded') AND o.paid_at<now()-interval '7 days' AND NOT EXISTS(SELECT 1 FROM settlement_entries e WHERE e.mode=o.mode AND e.entity_id=p.provider_payment_id AND e.issue IS NULL)
    UNION ALL SELECT 'Unmatched refund',f.id,f.updated_at::text FROM payment_refunds f JOIN payments p ON p.provider_payment_id=f.payment_id JOIN orders o ON o.id=p.order_id WHERE o.mode='live' AND f.status='processed' AND f.updated_at<now()-interval '7 days' AND NOT EXISTS(SELECT 1 FROM settlement_entries e WHERE e.mode=o.mode AND e.entity_id=f.id AND e.issue IS NULL)
  ) problems ORDER BY due NULLS FIRST LIMIT 100`);
  return rows;
}
