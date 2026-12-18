import type { Pool } from "pg";

const messages: Record<string, string> = {
  paid: "Payment confirmed. Your invoice is available in order history.",
  pending:
    "We’re confirming your payment. Please do not pay again while we check.",
  failed:
    "This payment attempt failed. If your account was debited, check the status before retrying.",
  refund_requested: "We received your refund request for review.",
  refund_approved: "Your refund has been approved for processing.",
  refund_rejected:
    "Your refund request was declined. Contact support with your order reference for details.",
  refund_pending: "Your refund is being processed.",
  refund_processed:
    "Your refund was processed. Your bank may take additional time to credit it.",
  refund_failed:
    "Your refund could not be completed. Please contact support with this reference.",
};
type Sender = (
  message: { to: string; subject: string; text: string },
  key: string,
  signal: AbortSignal,
) => Promise<{ id: string }>;

export async function sendNotice(
  pool: Pool,
  send: Sender,
  origin: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  await pool.query(
    `UPDATE payment_notices SET state='uncertain' WHERE state='sending' AND available_at<now()`,
  );
  const { rows } = await pool.query(`WITH candidate AS (
    SELECT n.id,o.provider_order_id,o.billing_snapshot->>'email' AS recipient,
      CASE WHEN n.kind IN ('failed','pending','paid') THEN o.status<>n.kind
      WHEN n.kind='refund_pending' THEN NOT EXISTS(SELECT 1 FROM payment_refunds f WHERE f.id=n.reference AND f.status='pending')
      WHEN n.kind='refund_approved' THEN EXISTS(SELECT 1 FROM payment_refunds f WHERE f.review_id::text=n.reference)
      WHEN n.kind='refund_requested' THEN EXISTS(SELECT 1 FROM refund_reviews v WHERE v.id::text=n.reference AND v.decision IS NOT NULL)
      ELSE false END AS stale
    FROM payment_notices n JOIN orders o ON o.id=n.order_id
    WHERE o.mode='live' AND n.state='queued' AND n.available_at<=now()
    ORDER BY n.created_at,n.id FOR UPDATE OF n SKIP LOCKED LIMIT 1)
    UPDATE payment_notices n SET state=CASE WHEN c.stale THEN 'superseded' ELSE 'sending' END,
    attempts=n.attempts+1,available_at=now()+interval '2 minutes' FROM candidate c WHERE c.id=n.id
    RETURNING n.*,c.recipient,c.provider_order_id`);
  const n = rows[0];
  if (!n || n.state !== "sending") return;
  try {
    if (!messages[n.kind] || !n.recipient) throw Error("Invalid notice.");
    const ref = n.kind.startsWith("refund_") ? "Refund" : "Payment";
    const message = {
      to: n.recipient,
      subject: "Vizha Invites · " + messages[n.kind].split(".")[0],
      text: [
        messages[n.kind],
        `Order ${n.provider_order_id}`,
        `${ref} ${n.reference} · INR ${(n.amount / 100).toFixed(2)}`,
        origin + "/account/#orders",
        origin + "/help/",
      ].join("\n\n"),
    };
    const result = await send(message, "payment-notice/" + n.id, signal);
    await pool.query(
      "UPDATE payment_notices SET state='accepted',provider_id=$2 WHERE id=$1 AND state='sending'",
      [n.id, result.id],
    );
  } catch (error) {
    const retry =
      (error as { status?: number })?.status === 429 && n.attempts < 5;
    await pool.query(
      "UPDATE payment_notices SET state=$2 WHERE id=$1 AND state='sending'",
      [n.id, retry ? "queued" : "uncertain"],
    );
  }
}
