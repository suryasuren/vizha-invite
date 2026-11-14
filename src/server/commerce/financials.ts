import type { PoolClient } from "pg";
import { BackendError } from "../environment";

// Cumulative integer allocation is deterministic, reconciles to the exact total,
// and uses BigInt for intermediate multiplication rather than floating point.
export function allocateMinorUnits(total: number, weights: number[]) {
  if (
    !Number.isSafeInteger(total) ||
    total < 0 ||
    weights.some((n) => !Number.isSafeInteger(n) || n < 0)
  )
    throw new BackendError("Invalid financial allocation.", 409);
  const denominator = weights.reduce((s, n) => s + BigInt(n), 0n);
  if (!denominator) {
    if (total) throw new BackendError("Cannot allocate a nonzero amount.", 409);
    return weights.map(() => 0);
  }
  let cumulative = 0n,
    previous = 0n;
  return weights.map((weight) => {
    cumulative += BigInt(weight);
    const next = (BigInt(total) * cumulative) / denominator;
    const allocated = Number(next - previous);
    previous = next;
    return allocated;
  });
}

// Read only original order data. A single legacy line has an unambiguous subtotal;
// ambiguous multi-line legacy prices remain unallocated instead of being invented.
export async function recordFinancials(client: PoolClient, orderId: string) {
  const order = (
    await client.query(
      "SELECT subtotal,discount,tax,amount FROM orders WHERE id=$1 FOR UPDATE",
      [orderId],
    )
  ).rows[0];
  if (!order) throw new BackendError("Order unavailable.", 404);
  const { rows } = await client.query(
    `SELECT i.id,i.snapshot,p.id AS product_id,p.code,v.id AS variant_id,v.sku,
       f.order_item_id AS recorded
     FROM order_items i LEFT JOIN products p ON p.legacy_design_id=i.product_id
     LEFT JOIN product_variants v ON v.product_id=p.id AND v.is_default
     LEFT JOIN order_item_financials f ON f.order_item_id=i.id
     WHERE i.order_id=$1 ORDER BY i.source_item_id`,
    [orderId],
  );
  if (!rows.length || rows.every((r) => r.recorded)) return 0;
  const lines = rows.map((r) => {
    const quantity = r.snapshot.quantity ?? 1;
    const unit =
      r.snapshot.unitAmount ??
      (rows.length === 1 && quantity === 1 ? order.subtotal : null);
    return {
      ...r,
      quantity,
      unit,
      subtotal: unit === null ? null : unit * quantity,
    };
  });
  if (
    lines.some(
      (r) =>
        !r.product_id ||
        !r.variant_id ||
        !Number.isSafeInteger(r.quantity) ||
        r.quantity < 1 ||
        r.unit === null ||
        !Number.isSafeInteger(r.unit) ||
        r.unit < 0 ||
        !Number.isSafeInteger(r.subtotal),
    ) ||
    lines.reduce((s, r) => s + (r.subtotal ?? 0), 0) !== order.subtotal
  )
    return 0;
  const discounts = allocateMinorUnits(
    order.discount,
    lines.map((r) => r.subtotal!),
  );
  const taxes = allocateMinorUnits(
    order.tax,
    lines.map((r, i) => r.subtotal! - discounts[i]),
  );
  let inserted = 0;
  for (let i = 0; i < lines.length; i++) {
    const r = lines[i];
    if (r.recorded) continue;
    const result = await client.query(
      `INSERT INTO order_item_financials(order_item_id,product_id,variant_id,product_code,sku,quantity,unit_amount,subtotal,discount,tax,amount)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(order_item_id) DO NOTHING`,
      [
        r.id,
        r.product_id,
        r.snapshot.variantId || r.variant_id,
        r.snapshot.productCode || r.code,
        r.snapshot.sku || r.sku,
        r.quantity,
        r.unit,
        r.subtotal,
        discounts[i],
        taxes[i],
        r.subtotal! - discounts[i] + taxes[i],
      ],
    );
    inserted += result.rowCount || 0;
  }
  return inserted;
}
