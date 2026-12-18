import type { PoolClient } from "pg";
import { BackendError } from "../environment";

export type Adjustments = {
  reversals?: {
    paymentId: string;
    refunds: NonNullable<Adjustments["refunds"]>;
  }[];
  refunds?: {
    id: string;
    amount: number;
    status: string;
    receipt: string | null;
    bank: string | null;
    created: number;
  }[];
  dispute?: {
    id: string;
    amount: number;
    status: string;
    respondBy: number | null;
  };
};

export async function notice(
  client: PoolClient,
  orderId: string,
  kind: string,
  reference: string,
  amount: number,
) {
  await client.query(
    `INSERT INTO payment_notices(order_id,kind,reference,amount)
    SELECT id,$2,$3,$4 FROM orders WHERE id=$1 AND mode='live'
    ON CONFLICT DO NOTHING`,
    [orderId, kind, reference, amount],
  );
}

// Caller holds the parent order lock. A review by itself is never proof of a refund.
export async function recordAdjustments(
  client: PoolClient,
  orderId: string,
  paymentId: string,
  refunded: number,
  state: Adjustments,
) {
  for (const r of state.refunds ?? []) {
    const result = await client.query(
      `INSERT INTO payment_refunds(id,payment_id,amount,status,bank_reference,initiated_at,review_id)
      VALUES($1,$2,$3,$4,$5,to_timestamp($6),(SELECT id FROM refund_reviews
        WHERE id::text=$7 AND payment_id=$2 AND amount=$3 AND decision='approved'))
      ON CONFLICT(id) DO UPDATE SET status=excluded.status,
        bank_reference=coalesce(excluded.bank_reference,payment_refunds.bank_reference),
        updated_at=CASE WHEN payment_refunds.status=excluded.status THEN payment_refunds.updated_at ELSE now() END
        WHERE payment_refunds.payment_id=excluded.payment_id AND payment_refunds.amount=excluded.amount
        AND (payment_refunds.status='pending' OR payment_refunds.status=excluded.status)
        RETURNING id`,
      [r.id, paymentId, r.amount, r.status, r.bank, r.created, r.receipt],
    );
    if (!result.rowCount) {
      const old = await client.query(
        "SELECT status FROM payment_refunds WHERE id=$1 AND payment_id=$2 AND amount=$3",
        [r.id, paymentId, r.amount],
      );
      if (old.rowCount && r.status === "pending") continue;
      throw new BackendError("Conflicting refund evidence.", 409);
    }
    await notice(client, orderId, "refund_" + r.status, r.id, r.amount);
  }
  if (state.refunds) {
    const sum = await client.query(
      "SELECT coalesce(sum(amount),0)::bigint AS total FROM payment_refunds WHERE payment_id=$1 AND status='processed'",
      [paymentId],
    );
    if (Number(sum.rows[0].total) !== refunded)
      throw new BackendError("Refund reconciliation incomplete.", 409);
  }
  const d = state.dispute;
  if (d) {
    const result = await client.query(
      `INSERT INTO payment_disputes(id,payment_id,amount,status,respond_by)
      VALUES($1,$2,$3,$4,to_timestamp($5)) ON CONFLICT(id) DO UPDATE SET
      status=CASE WHEN payment_disputes.status IN ('won','lost','closed') THEN payment_disputes.status ELSE excluded.status END,
      respond_by=excluded.respond_by,updated_at=now()
      WHERE payment_disputes.payment_id=excluded.payment_id AND payment_disputes.amount=excluded.amount`,
      [d.id, paymentId, d.amount, d.status, d.respondBy],
    );
    if (!result.rowCount)
      throw new BackendError("Dispute identity mismatch.", 409);
  }
}
