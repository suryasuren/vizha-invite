import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminFooter } from "@/features/admin/AdminFooter";
import { requireAdmin } from "@/server/admin/authorization";
import { limitOperation } from "@/server/request-limits";
import { issues, reviewRefund } from "@/server/payments/reviews";
import { BackendError } from "@/server/environment";
import { assertDatabaseSchema } from "@/server/database/schema";

export const dynamic = "force-dynamic";

async function access(write = false) {
  const h = await headers();
  const ctx = await requireAdmin(h);
  if (
    ctx.config.environment !== "staging" ||
    (write &&
      (h.get("origin") !== ctx.config.origin ||
        h.get("sec-fetch-site") === "cross-site"))
  )
    throw new BackendError("Unavailable.", 403);
  await limitOperation(
    ctx.pool,
    ctx.config,
    write ? "admin:write" : "admin:read",
    ctx.user.id,
  );
  await assertDatabaseSchema(ctx.pool);
  return ctx;
}

async function review(form: FormData) {
  "use server";
  const { pool, user } = await access(true);
  const keys = form.has("decision")
    ? ["id", "decision"]
    : ["payment", "paise", "item", "ticket", "reason"];
  let saved = false;
  try {
    await reviewRefund(
      pool,
      user.id,
      Object.fromEntries(keys.map((k) => [k, form.get(k)])),
    );
    saved = true;
  } catch (error) {
    if (!(error instanceof BackendError)) throw error;
  }
  redirect("/admin/payments/?result=" + (saved ? "saved" : "check"));
}

export default async function Payments({
  searchParams,
}: {
  searchParams: Promise<{ result?: string; order?: string }>;
}) {
  const context = await access().catch((error) => {
    if (error instanceof BackendError && [401, 403].includes(error.status))
      redirect("/admin/login/");
    if (error instanceof BackendError && error.code === "SCHEMA_MISMATCH")
      return null;
    throw error;
  });
  if (!context)
    return (
      <>
        <main className="admin-canvas">
          <h1>Payment reviews unavailable</h1>
          <p>This environment needs the payment operations database update.</p>
        </main>
        <AdminFooter />
      </>
    );
  const { pool } = context;
  const { result, order } = await searchParams;
  const problems = await issues(pool);
  const reviews =
    await pool.query(`SELECT v.id,v.ticket,v.reason,v.payment_id,v.amount,v.item_id,v.decision,f.id AS refund,f.status
    FROM refund_reviews v LEFT JOIN payment_refunds f ON f.review_id=v.id
    ORDER BY (decision IS NULL) DESC,requested_at DESC LIMIT 50`);
  const purchases =
    order && /^order_[A-Za-z0-9]{1,80}$/.test(order)
      ? (
          await pool.query(
            `SELECT p.provider_payment_id AS payment,p.amount-p.refunded_amount AS balance,
    i.id,i.product_name,f.amount FROM orders o JOIN payments p ON p.order_id=o.id
    JOIN order_items i ON i.order_id=o.id LEFT JOIN order_item_financials f ON f.order_item_id=i.id
    WHERE o.mode='test' AND o.provider_order_id=$1 AND o.status='paid' AND p.status='captured' LIMIT 5`,
            [order],
          )
        ).rows
      : [];
  const content = (
    <main className="admin-canvas">
      <header className="admin-page-header">
        <h1>Payment reviews · Test mode</h1>
        <a href="/admin/">Templates</a>
      </header>
      {result && (
        <p role="status">
          {result === "saved"
            ? "Review saved. No money moved."
            : "Review not saved. Check the ticket, available balance and previous decisions."}
        </p>
      )}
      <section className="admin-library">
        <h2>Needs attention</h2>
        {!problems.length ? (
          <p>No outstanding exceptions.</p>
        ) : (
          <ul>
            {problems.map((r, i) => (
              <li key={i}>
                {r.issue} · {r.reference} · {r.due}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="admin-library">
        <h2>Record a support request</h2>
        <form method="get">
          <label>
            Razorpay order ID
            <input name="order" defaultValue={order} required maxLength={86} />
          </label>
          <button className="admin-secondary">Find payment</button>
        </form>
        {order &&
          (!purchases.length ? (
            <p>No refundable test payment found.</p>
          ) : (
            <form action={review}>
              <p>
                {purchases[0].payment} · ₹
                {(purchases[0].balance / 100).toFixed(2)} before reservations
              </p>
              <input
                name="payment"
                type="hidden"
                value={purchases[0].payment}
              />
              <label>
                Support ticket
                <input name="ticket" required pattern="[A-Za-z0-9_\-]{4,64}" />
              </label>
              <label>
                Reason
                <select name="reason">
                  {[
                    "delivery",
                    "duplicate",
                    "design",
                    "cancellation",
                    "other",
                  ].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label>
                Allocation
                <select name="item">
                  <option value="">Order credit</option>
                  {purchases
                    .filter((p) => p.amount)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.product_name} · {p.id} · ₹
                        {(p.amount / 100).toFixed(2)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Amount in paise
                <input
                  name="paise"
                  required
                  type="number"
                  min="1"
                  max={purchases[0].balance}
                />
              </label>
              <button className="admin-primary">Record request</button>
            </form>
          ))}
      </section>
      <section className="admin-library">
        <h2>Refund decisions</h2>
        <p>
          Approval reserves the amount. Process an approved refund once in
          Razorpay test mode using the review ID as the receipt. Check the
          provider before retrying.
        </p>
        {!reviews.rowCount && <p>No reviews yet.</p>}
        {reviews.rows.map((v) => (
          <article key={v.id}>
            <strong>
              {v.ticket} · {v.reason} · ₹{(v.amount / 100).toFixed(2)} ·{" "}
              {v.status ?? v.decision ?? "Requested"}
            </strong>
            <p>
              Payment {v.payment_id} · {v.item_id ?? "Order credit"} · Review{" "}
              {v.id} {v.refund}
            </p>
            {!v.decision && (
              <form action={review}>
                <input type="hidden" name="id" value={v.id} />
                <button
                  className="admin-secondary"
                  name="decision"
                  value="rejected"
                >
                  Reject
                </button>
                <button
                  className="admin-primary"
                  name="decision"
                  value="approved"
                >
                  Approve
                </button>
              </form>
            )}
          </article>
        ))}
      </section>
    </main>
  );
  return (
    <>
      {content}
      <AdminFooter owner={context.access.owner} />
    </>
  );
}
