import { PaymentError } from "./config.js";

function invalid() {
  throw new PaymentError(
    "Financial details could not be verified. Check the order again.",
    502,
  );
}

// Use current provider records, never the delivery order of webhooks.
export async function adjustments(api, payment, event) {
  const refunds = [];
  const ids = new Set();
  let processed = 0,
    reserved = 0;
  const target = event?.resourceId;
  if (
    payment.amount_refunded ||
    payment.status === "refunded" ||
    event?.type?.startsWith("refund.") ||
    event?.checkRefunds
  ) {
    for (let skip = 0; skip < 500; skip += 100) {
      const page = await api(
        `payments/${payment.id}/refunds?count=100&skip=${skip}`,
      );
      if (!Array.isArray(page?.items) || page.items.length > 100) invalid();
      for (const r of page.items) {
        if (
          typeof r?.id !== "string" ||
          !/^rfnd_[A-Za-z0-9]{1,80}$/.test(r.id) ||
          ids.has(r.id) ||
          r.payment_id !== payment.id ||
          r.currency !== payment.currency ||
          !Number.isSafeInteger(r.amount) ||
          r.amount <= 0 ||
          r.amount > payment.amount ||
          !Number.isSafeInteger(r.created_at) ||
          r.created_at <= 0 ||
          !["pending", "processed", "failed"].includes(r.status)
        )
          invalid();
        ids.add(r.id);
        if (r.status === "processed") processed += r.amount;
        if (r.status !== "failed") reserved += r.amount;
        const bank = r.acquirer_data?.arn ?? r.acquirer_data?.rrn;
        refunds.push({
          id: r.id,
          status: r.status,
          amount: r.amount,
          created: r.created_at,
          receipt: typeof r.receipt === "string" ? r.receipt : null,
          bank:
            typeof bank === "string" && /^[a-zA-Z0-9-]{4,64}$/.test(bank)
              ? bank
              : null,
        });
      }
      if (page.items.length < 100) break;
      if (skip === 400) invalid();
    }
    if (
      reserved > payment.amount ||
      processed !== payment.amount_refunded ||
      (payment.status === "refunded" && processed !== payment.amount)
    )
      invalid();
    if (target?.startsWith("rfnd_")) {
      const match = refunds.find((r) => r.id === target);
      if (
        !match ||
        (["refund.failed", "refund.processed"].includes(event.type) &&
          event.type !== "refund." + match.status)
      )
        invalid();
    }
  }
  if (!target?.startsWith("disp_")) return { refunds };
  const d = await api("disputes/" + target);
  return { refunds, dispute: verifiedDispute(d, payment, target) };
}

export function verifiedDispute(d, payment, target) {
  if (
    typeof target !== "string" ||
    !/^disp_[A-Za-z0-9]{1,80}$/.test(target) ||
    d?.id !== target ||
    d.payment_id !== payment.id ||
    d.currency !== payment.currency ||
    !Number.isSafeInteger(d.amount) ||
    d.amount < 1 ||
    d.amount > payment.amount ||
    typeof d.status !== "string" ||
    !/^[a-z_]{1,40}$/.test(d.status)
  )
    invalid();
  return {
    id: d.id,
    status: d.status,
    amount: d.amount,
    respondBy: Number.isSafeInteger(d.respond_by) ? d.respond_by : null,
  };
}
