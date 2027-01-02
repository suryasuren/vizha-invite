import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { transaction } from "../database/pool";

// An unallocated partial credit never revokes unrelated invitations.
export const itemFullyRefunded = `EXISTS (
 SELECT 1 FROM refund_reviews v JOIN payment_refunds r ON r.review_id=v.id
 JOIN order_item_financials f ON f.order_item_id=v.item_id
 WHERE v.item_id=i.id AND v.order_id=i.order_id AND r.status='processed'
 GROUP BY f.amount HAVING sum(r.amount)>=f.amount)`;

// Hold a cancellation or a fully reserved line until the outcome is verified.
// A failed refund releases this hold. Only a processed refund cancels a job.
export const deliveryHeld = `EXISTS (
  SELECT 1 FROM refund_reviews v LEFT JOIN payment_refunds r ON r.review_id=v.id
  LEFT JOIN order_item_financials f ON f.order_item_id=i.id
  JOIN orders parent ON parent.id=v.order_id
  WHERE v.order_id=i.order_id AND v.decision='approved' AND (v.item_id=i.id OR v.item_id IS NULL)
    AND r.status IS DISTINCT FROM 'failed'
  GROUP BY v.item_id,f.amount,parent.amount
  HAVING bool_or(r.status IS DISTINCT FROM 'processed') AND
    (bool_or(v.reason='cancellation') OR sum(v.amount)>=CASE WHEN v.item_id IS NULL THEN parent.amount ELSE f.amount END)
)`;

// Resolve the purchased catalogue type independently of the requested renderer.
// Check the same identity again when the lease transitions to sending. Do not
// substitute a different publication or use current marketing names as IDs.
export const deliveryProduct = `
  JOIN products dp ON dp.legacy_design_id=i.product_id
    AND i.snapshot->>'design'=dp.legacy_design_id::text
    AND (i.snapshot->>'catalogProductId' IS NULL OR i.snapshot->>'catalogProductId'=dp.id::text)
  JOIN product_types dt ON dt.id=dp.type_id AND (
    (dt.code='digital-e-invitation' AND i.snapshot->>'origin' IN ('basic','studio')
      AND dp.video_publication_id IS NULL AND i.snapshot->>'videoId' IS NULL)
    OR (dt.code='video-invitation' AND i.snapshot->>'origin'='video'
      AND i.snapshot->>'videoId'=dp.video_publication_id::text)
  )`;

// Bind the same mode, account, billing address and settled payment at every
// boundary. A staging worker can never claim a live job (or vice versa).
export function deliveryEligibility(recipient: "$2" | "$3" | "$5") {
  return `o.status='paid' AND (
    (${recipient}::text IS NULL AND o.mode='live') OR
    (o.mode='test' AND i.snapshot->>'origin' IN ('basic','studio','video')
     AND lower(o.billing_snapshot->>'email')=${recipient}
     AND EXISTS (SELECT 1 FROM users u WHERE u.id=o.user_id
       AND u."emailVerified" AND lower(u.email)=${recipient})
     AND EXISTS (SELECT 1 FROM payments p WHERE p.order_id=o.id
       AND p.status='captured' AND p.amount=o.amount AND p.currency=o.currency
       AND p.refunded_amount<p.amount)))`;
}

export async function syncDeliveryJobs(
  client: PoolClient,
  orderId: string,
  ledger = true,
  testRecipient: string | null = null,
) {
  await client.query(
    `INSERT INTO delivery_jobs(order_item_id)
     SELECT i.id FROM order_items i JOIN orders o ON o.id=i.order_id
     WHERE o.id=$1 AND ${deliveryEligibility("$2")}
     ON CONFLICT(order_item_id) DO NOTHING`,
    [orderId, testRecipient],
  );
  await client.query(
    `UPDATE delivery_jobs j SET state=CASE WHEN j.state='sending' THEN 'uncertain' ELSE 'cancelled' END,
       lease_token=NULL,lease_until=NULL,failure_code='ORDER_REFUNDED',updated_at=now()
     FROM order_items i JOIN orders o ON o.id=i.order_id
     WHERE j.order_item_id=i.id AND o.id=$1 AND (o.status='refunded' ${ledger ? "OR " + itemFullyRefunded : ""})
       AND j.state IN ('queued','leased','sending')`,
    [orderId],
  );
}

type DeliveryLease = {
  id: string;
  token: string;
  orderId: string;
  itemId: string;
  attempts: number;
  testRecipient: string | null;
};

export async function claimDeliveryJob(
  pool: Pool,
  leaseSeconds = 120,
  testRecipient: string | null = null,
): Promise<DeliveryLease | null> {
  if (
    !Number.isInteger(leaseSeconds) ||
    leaseSeconds < 30 ||
    leaseSeconds > 900
  )
    throw Error("Delivery lease must be between 30 and 900 seconds.");
  const token = randomUUID();
  const { rows } = await pool.query(
    `WITH next AS (
       SELECT j.id,i.order_id FROM delivery_jobs j JOIN order_items i ON i.id=j.order_item_id
       JOIN orders o ON o.id=i.order_id
       WHERE j.state='queued' AND j.available_at<=now() AND j.attempts<5
         AND ${deliveryEligibility("$3")} AND NOT ${deliveryHeld} AND NOT ${itemFullyRefunded}
       ORDER BY j.available_at,j.id FOR UPDATE OF j SKIP LOCKED LIMIT 1
     ) UPDATE delivery_jobs j SET state='leased',attempts=j.attempts+1,lease_token=$1,
         lease_until=now()+$2*interval '1 second',updated_at=now()
       FROM next WHERE j.id=next.id
       RETURNING j.id,j.lease_token AS token,next.order_id AS "orderId",j.order_item_id AS "itemId",j.attempts`,
    [token, leaseSeconds, testRecipient],
  );
  return rows[0] ? { ...rows[0], testRecipient } : null;
}

export async function beginDeliverySend(
  pool: Pool,
  lease: DeliveryLease,
  payloadSha256: string,
) {
  if (!/^[0-9a-f]{64}$/.test(payloadSha256))
    throw Error("Invalid delivery payload digest.");
  return transaction(pool, async (client) => {
    const { rows } = await client.query(
      "SELECT status,mode FROM orders WHERE id=$1 FOR UPDATE",
      [lease.orderId],
    );
    if (rows[0]?.status !== "paid") return false;
    const result = await client.query(
      `UPDATE delivery_jobs j SET state='sending',payload_sha256=$3,updated_at=now()
       FROM order_items i JOIN orders o ON o.id=i.order_id
       ${deliveryProduct}
       WHERE ${deliveryEligibility("$5")} AND j.id=$1 AND j.lease_token=$2 AND j.state='leased'
         AND j.lease_until>now() AND i.id=j.order_item_id AND i.order_id=$4 AND NOT ${deliveryHeld} AND NOT ${itemFullyRefunded}`,
      [
        lease.id,
        lease.token,
        payloadSha256,
        lease.orderId,
        lease.testRecipient,
      ],
    );
    return result.rowCount === 1;
  });
}

export async function acceptDeliverySend(
  pool: Pool,
  lease: DeliveryLease,
  providerMessageId: string,
) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(providerMessageId))
    throw Error("Invalid provider message identifier.");
  const result = await pool.query(
    `UPDATE delivery_jobs SET state='accepted',provider_message_id=$3,lease_token=NULL,lease_until=NULL,
       failure_code=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2 AND state='sending' AND lease_until>now()`,
    [lease.id, lease.token, providerMessageId],
  );
  return result.rowCount === 1;
}

export async function failDeliveryPreparation(
  pool: Pool,
  lease: DeliveryLease,
) {
  const result = await pool.query(
    `UPDATE delivery_jobs SET state=CASE WHEN attempts>=5 THEN 'dead' ELSE 'queued' END,
       available_at=now()+least(3600,30*power(2,attempts-1))*interval '1 second',
       lease_token=NULL,lease_until=NULL,failure_code='PREPARATION_FAILED',updated_at=now()
     WHERE id=$1 AND lease_token=$2 AND state='leased' AND lease_until>now()`,
    [lease.id, lease.token],
  );
  return result.rowCount === 1;
}

export async function recordDeliveryRejection(
  pool: Pool,
  lease: DeliveryLease,
  retry: boolean,
) {
  await pool.query(
    `UPDATE delivery_jobs SET state=CASE WHEN $3 AND attempts<5 THEN 'queued' ELSE 'dead' END,
       available_at=now()+least(3600,30*power(2,attempts-1))*interval '1 second',
       lease_token=NULL,lease_until=NULL,
       failure_code=CASE WHEN $3 THEN 'RATE_LIMITED' ELSE 'SEND_REJECTED' END,updated_at=now()
     WHERE id=$1 AND lease_token=$2 AND state='sending' AND lease_until>now()`,
    [lease.id, lease.token, retry],
  );
}

export async function recoverExpiredDeliveries(
  pool: Pool,
  batchSize = 100,
  mode?: "test" | "live",
) {
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 1000)
    throw Error("Delivery recovery batch must be between 1 and 1000.");
  const result = await pool.query(
    `WITH expired AS (SELECT j.id FROM delivery_jobs j JOIN order_items i ON i.id=j.order_item_id
       JOIN orders o ON o.id=i.order_id WHERE j.state IN ('leased','sending') AND j.lease_until<=now()
       AND ($2::text IS NULL OR o.mode=$2)
       ORDER BY j.lease_until,j.id FOR UPDATE OF j SKIP LOCKED LIMIT $1)
     UPDATE delivery_jobs SET state=CASE WHEN state='sending' THEN 'uncertain' WHEN attempts>=5 THEN 'dead' ELSE 'queued' END,
       available_at=now()+least(3600,30*power(2,attempts-1))*interval '1 second',
       failure_code=CASE WHEN state='sending' THEN 'SEND_OUTCOME_UNKNOWN' ELSE 'LEASE_EXPIRED' END,
       lease_token=NULL,lease_until=NULL,updated_at=now()
     WHERE id IN (SELECT id FROM expired)`,
    [batchSize, mode ?? null],
  );
  return result.rowCount;
}

export async function deliveryQueueStatus(pool: Pool) {
  const { rows } = await pool.query(
    `SELECT state,count(*)::text AS count,
       count(*) FILTER (WHERE state='queued' AND available_at<=now())::text AS ready,
       count(*) FILTER (WHERE state IN ('leased','sending') AND lease_until<=now())::text AS expired,
       floor(extract(epoch FROM now()-min(created_at)))::integer AS "oldestAgeSeconds"
     FROM delivery_jobs GROUP BY state ORDER BY state`,
  );
  return rows;
}

export async function holdUncertainDelivery(pool: Pool, lease: DeliveryLease) {
  const result = await pool.query(
    `UPDATE delivery_jobs SET state='uncertain',lease_token=NULL,lease_until=NULL,
       failure_code='SEND_OUTCOME_UNKNOWN',updated_at=now()
     WHERE id=$1 AND lease_token=$2 AND state='sending'`,
    [lease.id, lease.token],
  );
  return result.rowCount === 1;
}
