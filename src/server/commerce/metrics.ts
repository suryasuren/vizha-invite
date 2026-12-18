import type { Pool } from "pg";
import { BackendError } from "../environment";

export async function productMetrics(
  pool: Pool,
  mode: "test" | "live",
  page = 1,
  productId?: string,
) {
  if (
    !["test", "live"].includes(mode) ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 10000
  )
    throw new BackendError("Choose a valid reporting mode and page.", 400);
  const { rows } = await pool.query(
    `WITH settled AS (
       SELECT o.id,o.amount,
         least(o.amount::bigint,sum(p.refunded_amount)) AS refunded
       FROM orders o JOIN payments p ON p.order_id=o.id
       WHERE o.mode=$1 AND o.currency='INR' AND p.status IN ('captured','refunded')
       GROUP BY o.id
     ), credits AS (
       SELECT v.item_id,sum(r.amount) AS credit FROM payment_refunds r JOIN refund_reviews v ON v.id=r.review_id
       WHERE v.item_id IS NOT NULL AND r.status='processed' GROUP BY v.item_id
     ), lines AS (
       SELECT i.id,i.order_id,coalesce(f.product_id,p.id) AS product_id,
         f.quantity,f.subtotal,f.discount,f.tax,f.amount,f.order_item_id,
         coalesce(c.credit,0) AS credit,f.amount-coalesce(c.credit,0) AS remaining,
         s.refunded-sum(coalesce(c.credit,0)) OVER(PARTITION BY i.order_id) AS refunded,
         s.amount-sum(coalesce(c.credit,0)) OVER(PARTITION BY i.order_id) AS order_amount,
         sum(f.amount-coalesce(c.credit,0)) OVER(PARTITION BY i.order_id ORDER BY i.source_item_id ROWS UNBOUNDED PRECEDING) AS cumulative,
         count(f.order_item_id) OVER(PARTITION BY i.order_id)=count(*) OVER(PARTITION BY i.order_id) AS complete
       FROM settled s JOIN order_items i ON i.order_id=s.id
       LEFT JOIN credits c ON c.item_id=i.id
       LEFT JOIN order_item_financials f ON f.order_item_id=i.id
       LEFT JOIN products p ON p.legacy_design_id=i.product_id
     ), sales AS (
       SELECT product_id,count(DISTINCT order_id) AS purchases,
         sum(coalesce(quantity,1)) AS units,
         sum(subtotal::bigint-discount) AS revenue,
         sum(amount) AS collected,
         sum(credit+CASE WHEN complete AND order_amount>0 THEN
           floor(refunded::numeric*cumulative/order_amount)-floor(refunded::numeric*(cumulative-remaining)/order_amount)
           ELSE 0 END) AS refunds,
         count(*) FILTER(WHERE order_item_id IS NULL) AS missing,
         count(DISTINCT order_id) FILTER(WHERE NOT complete AND refunded>0) AS unallocated_refund_orders
       FROM lines GROUP BY product_id
     ), saved AS (
       SELECT i.catalog_product_id AS product_id,count(DISTINCT c.user_id) AS users,
         count(DISTINCT c.user_id) FILTER(WHERE c.updated_at >= now()-interval '30 days') AS active_users,
         count(*) AS copies
       FROM cart_items i JOIN carts c ON c.id=i.cart_id GROUP BY i.catalog_product_id
     )
     SELECT p.id,p.code,p.name,p.status,t.code AS "productType",$1::text AS mode,'INR' AS currency,
       coalesce(s.purchases,0)::text AS "completedPurchases",
       coalesce(s.units,0)::text AS "unitsPurchased",
       coalesce(s.revenue,0)::text AS "revenueExcludingTaxBeforeRefunds",
       coalesce(s.collected,0)::text AS "collectedIncludingTax",
       coalesce(s.refunds,0)::text AS "allocatedRefundsIncludingTax",
       (coalesce(s.collected,0)-coalesce(s.refunds,0))::text AS "netCollectedIncludingTax",
       coalesce(s.missing,0)::text AS "missingFinancialLines",
       coalesce(s.unallocated_refund_orders,0)::text AS "unallocatedRefundOrders",
       coalesce(c.users,0)::text AS "savedCartUsers",
       coalesce(c.active_users,0)::text AS "activeSavedCartUsers30d",
       coalesce(c.copies,0)::text AS "savedCartCopies"
     FROM products p JOIN product_types t ON t.id=p.type_id
     LEFT JOIN sales s ON s.product_id=p.id LEFT JOIN saved c ON c.product_id=p.id
     WHERE ($3::uuid IS NULL OR p.id=$3)
     ORDER BY p.code,p.id LIMIT 51 OFFSET $2`,
    [mode, (page - 1) * 50, productId || null],
  );
  return {
    mode,
    currency: "INR",
    monetaryUnit: "paise",
    refundAttribution: "explicit-lines-then-proportional-balance",
    cartScope: "authenticated-saved-carts-in-this-environment",
    products: rows.slice(0, 50),
    page,
    hasMore: rows.length > 50,
  };
}
