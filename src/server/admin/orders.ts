import type { Pool } from "pg";
import type { z } from "zod";
import { adminRequestSchemas, type adminResponseSchemas } from "./contracts.js";
import { requireAdmin } from "./authorization";
import { BackendError } from "../environment";
import { apiError, readJSON, requireOrigin } from "../http";
import { limitOperation } from "../request-limits";
import { visibleInOrderHistory } from "../commerce/order-history";
import { deliveryOutcomeJoin } from "../delivery/outcomes";
import { contractJSON } from "../api/contracts.js";

export type OrderFilters = z.infer<typeof adminRequestSchemas.adminOrders>;
export type OrderPage = z.infer<typeof adminResponseSchemas.adminOrders>;

// Use the purchased version, even after a design is withdrawn or replaced.
// A bit per type lets PostgreSQL read the potentially large snapshot once
// per item when counting orders. Repeated items never inflate a count.
const itemKind = `CASE i.snapshot->>'origin'
  WHEN 'basic' THEN 1 WHEN 'studio' THEN 1 WHEN 'video' THEN 2
  -- Older checkouts predate origin. Only those rows need a catalogue lookup.
  ELSE coalesce((
    SELECT CASE t.code WHEN 'digital-e-invitation' THEN 1 WHEN 'video-invitation' THEN 2 ELSE 0 END
    FROM products p JOIN product_types t ON t.id=p.type_id
    WHERE p.legacy_design_id=i.product_id
  ),0) END`;

// Keep invoice codes searchable. Show a renumbered design only if its
// permanent product or publication ID matches the original purchase.
const codeJoins = `LEFT JOIN order_item_financials f ON f.order_item_id=i.id
  LEFT JOIN products p ON p.legacy_design_id=i.product_id`;
const checkoutCode = `coalesce(f.product_code, nullif(i.snapshot->>'productCode',''))`;
const itemCode = `CASE WHEN p.code ~ '^VI-0[1-4]-[0-9]{4}$'
  AND (f.product_id IS NOT NULL OR i.snapshot->>'catalogProductId' IS NOT NULL
    OR i.snapshot->>'videoId' IS NOT NULL)
  AND (f.product_id IS NULL OR f.product_id=p.id)
  AND (i.snapshot->>'catalogProductId' IS NULL OR i.snapshot->>'catalogProductId'=p.id::text)
  AND (i.snapshot->>'videoId' IS NULL OR i.snapshot->>'videoId'=p.video_publication_id::text)
  THEN p.code ELSE coalesce(${checkoutCode},p.code) END`;

// One statement keeps both sets of counts and the page on the same snapshot.
// Group small keys first. Only fetch billing, payment and job details for the page.
export async function listOrders(
  pool: Pool,
  filters: OrderFilters,
): Promise<OrderPage> {
  const { page, q, kind, days, status, mode } = filters;
  const { rows } = await pool.query<OrderPage>(
    `
    WITH candidates AS (
      SELECT o.id, o.created_at,
        (now() AT TIME ZONE 'Asia/Kolkata')::date -
          (o.created_at AT TIME ZONE 'Asia/Kolkata')::date AS age,
        bit_or(${itemKind}) AS kinds
      FROM orders o LEFT JOIN order_items i ON i.order_id=o.id
      WHERE ($1='all' OR o.status=$1) AND ($2='all' OR o.mode=$2)
        AND o.created_at<=now() AND ${visibleInOrderHistory}
        AND ($3='' OR strpos(lower(concat_ws(' ',o.provider_order_id,o.receipt,
          o.billing_snapshot->>'name',o.billing_snapshot->>'email',o.billing_snapshot->>'phone')),lower($3))>0
          OR o.id IN (SELECT order_id FROM payments WHERE strpos(lower(provider_payment_id),lower($3))>0)
          OR o.id IN (SELECT i.order_id FROM order_items i ${codeJoins}
            WHERE strpos(lower(i.product_name),lower($3))>0
              OR strpos(lower(${checkoutCode}),lower($3))>0
              OR strpos(lower(${itemCode}),lower($3))>0))
      GROUP BY o.id
    ), matches AS (
      SELECT id,created_at,age,(kinds & 1)<>0 AS card,(kinds & 2)<>0 AS video,
        ($4='all' OR ($4='card' AND (kinds & 1)<>0) OR ($4='video' AND (kinds & 2)<>0)) AS by_kind,
        ($5::int=0 OR age<$5) AS by_date
      FROM candidates
    ), totals AS (
      SELECT jsonb_build_object(
        'all',count(*) FILTER (WHERE by_date),
        'card',count(*) FILTER (WHERE by_date AND card),
        'video',count(*) FILTER (WHERE by_date AND video)
      ) AS counts, jsonb_build_object(
        '0',count(*) FILTER (WHERE by_kind),
        '7',count(*) FILTER (WHERE by_kind AND age<7),
        '15',count(*) FILTER (WHERE by_kind AND age<15),
        '30',count(*) FILTER (WHERE by_kind AND age<30),
        '60',count(*) FILTER (WHERE by_kind AND age<60),
        '90',count(*) FILTER (WHERE by_kind AND age<90)
      ) AS periods FROM matches
    ), selected AS (
      SELECT id FROM matches WHERE by_kind AND by_date
      ORDER BY created_at DESC,id DESC LIMIT 10 OFFSET $6
    )
    SELECT counts,periods,coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'orderId',o.provider_order_id,'receipt',o.receipt,'mode',o.mode,'status',o.status,
        'createdAt',o.created_at,'paidAt',o.paid_at,
        'name',coalesce(o.billing_snapshot->>'name',''),
        'email',coalesce(o.billing_snapshot->>'email',''),
        'phone',coalesce(o.billing_snapshot->>'phone',''),
        'subtotal',o.subtotal,'discount',o.discount,'tax',o.tax,'amount',o.amount,
        'captured',coalesce(p.captured,0),'refunded',coalesce(p.refunded,0),
        'paymentId',p.payment_id,'method',p.method,
        'items',coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'name',i.product_name,'code',${itemCode},'language',i.snapshot->>'language',
            'kind',CASE ${itemKind} WHEN 1 THEN 'card' WHEN 2 THEN 'video' ELSE 'unknown' END,
            'delivery',coalesce(receipt.value,j.state),'updated',coalesce(receipt.updated_at,j.updated_at),'attempts',j.attempts,'failure',j.failure_code
          ) ORDER BY i.source_item_id)
          FROM order_items i ${codeJoins}
          ${deliveryOutcomeJoin}
          WHERE i.order_id=o.id
        ),'[]'::jsonb)
      ) ORDER BY o.created_at DESC,o.id DESC)
      FROM selected s JOIN orders o ON o.id=s.id
      LEFT JOIN LATERAL (
        SELECT sum(amount) FILTER (WHERE settled) OVER () AS captured,
          sum(refunded_amount) FILTER (WHERE settled) OVER () AS refunded,
          provider_payment_id AS payment_id,method
        FROM (SELECT id,amount,refunded_amount,method,provider_payment_id,verified_at,
          status IN ('captured','refunded') AS settled FROM payments WHERE order_id=o.id) payments_for_order
        ORDER BY settled DESC,verified_at DESC,id LIMIT 1
      ) p ON true
    ),'[]'::jsonb) AS orders FROM totals`,
    [status, mode, q, kind, days, (page - 1) * 10],
  );
  return rows[0];
}

export async function searchOrders(request: Request) {
  try {
    const { pool, config, user } = await requireAdmin(request.headers, "owner");
    requireOrigin(request, config);
    await limitOperation(pool, config, "admin:read", user.id);
    const input = adminRequestSchemas.adminOrders.safeParse(
      await readJSON(request),
    );
    if (!input.success)
      throw new BackendError("Check the order filters and try again.", 400);
    return contractJSON("adminOrders", await listOrders(pool, input.data));
  } catch (error) {
    return apiError(error);
  }
}
