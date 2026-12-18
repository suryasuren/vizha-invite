import type { Pool } from "pg";
import { transaction } from "../database/pool";

type Mode = "test" | "live";
type API = (path: string) => Promise<unknown>;

// Claim briefly, then release database locks before any network operations.
export async function reconcileDue(
  pool: Pool,
  mode: Mode,
  recheck: (order: string, refunds: boolean) => Promise<unknown>,
  signal: AbortSignal,
) {
  const { rows } = await pool.query(
    `WITH due AS (
    SELECT id FROM orders WHERE mode=$1 AND check_after<=now()
    ORDER BY check_after,id FOR UPDATE SKIP LOCKED LIMIT 4
  ) UPDATE orders o SET check_after=date_trunc('milliseconds',now())+interval '2 minutes'
   FROM due WHERE o.id=due.id RETURNING o.id,o.provider_order_id,o.status,o.check_after`,
    [mode],
  );
  await Promise.all(
    rows.map(async (row) => {
      if (signal.aborted) return;
      let ok = false;
      try {
        await recheck(
          row.provider_order_id,
          ["paid", "refunded"].includes(row.status),
        );
        ok = true;
      } catch {
        /* A transport failure leaves the financial state untouched. */
      }
      await pool.query(
        `UPDATE orders o SET check_failures=CASE WHEN $3 THEN 0 ELSE check_failures+1 END,
      check_after=CASE
        WHEN NOT $3 THEN now()+least(60,power(2,least(check_failures,6)))*interval '1 minute'
        WHEN EXISTS(SELECT 1 FROM payments p JOIN payment_refunds r ON r.payment_id=p.provider_payment_id WHERE p.order_id=o.id AND r.status='pending')
          OR EXISTS(SELECT 1 FROM refund_reviews v WHERE v.order_id=o.id AND decision='approved' AND NOT EXISTS(SELECT 1 FROM payment_refunds f WHERE f.review_id=v.id)) THEN now()+interval '10 minutes'
        WHEN status='refunded' THEN NULL
        WHEN status='paid' THEN now()+CASE WHEN paid_at<now()-interval '30 days' THEN interval '7 days' ELSE interval '1 day' END
        WHEN status='pending' THEN now()+interval '3 minutes'
        WHEN created_at<now()-interval '4 days' THEN NULL
        WHEN created_at<now()-interval '2 hours' THEN now()+interval '1 hour'
        ELSE now()+interval '5 minutes' END
      WHERE id=$1 AND check_after=$2`,
        [row.id, row.check_after, ok],
      );
    }),
  );
  return rows.length;
}

type Entry = {
  entity_id: string;
  type: string;
  amount: number;
  credit: number;
  debit: number;
  fee: number;
  settled: boolean;
  settlement_id: string | null;
  currency: string;
  payment_id?: string;
  order_id?: string;
};
function parseEntry(item: Entry) {
  if (
    !item ||
    typeof item.entity_id !== "string" ||
    !/^[A-Za-z0-9_-]{1,100}$/.test(item.entity_id) ||
    typeof item.type !== "string" ||
    !/^[a-z_]{1,50}$/.test(item.type) ||
    typeof item.settled !== "boolean" ||
    ![item.amount, item.credit, item.debit, item.fee].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    (item.settlement_id != null &&
      !/^setl_[a-zA-Z0-9]+$/.test(item.settlement_id))
  )
    throw Error("Invalid settlement entry.");
  return item;
}

export async function reconcileSettlement(
  pool: Pool,
  mode: Mode,
  day: string,
  api: API,
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    throw Error("Invalid settlement date.");
  const [year, month, date] = day.split("-");
  const seen = new Set<string>();
  const entries: Entry[] = [];
  for (let skip = 0; skip < 2000; skip += 100) {
    const result = (await api(
      `settlements/recon/combined?year=${year}&month=${month}&day=${date}&count=100&skip=${skip}`,
    )) as { items: Entry[]; count?: number | string; has_more?: boolean };
    if (
      !Array.isArray(result?.items) ||
      result.items.length > 100 ||
      (result.count !== undefined &&
        String(result.count) !== String(result.items.length)) ||
      (result.has_more !== undefined && typeof result.has_more !== "boolean") ||
      (result.has_more && result.items.length < 100)
    )
      throw Error("Missing settlement page.");
    for (const item of result.items) {
      const entry = parseEntry(item);
      if (seen.has(entry.entity_id)) throw Error("Duplicate settlement entry.");
      entries.push(entry);
      seen.add(entry.entity_id);
    }
    if (result.items.length < 100 || result.has_more === false) break;
    if (skip === 1900)
      throw Error("Settlement requires manual reconciliation.");
  }
  const facts = entries.map((e) => ({
    id: e.entity_id,
    kind: e.type,
    amount: e.amount,
    credit: e.credit,
    debit: e.debit,
    fee: e.fee,
    settlement: e.settlement_id,
    order_id: e.order_id,
    payment_id: e.payment_id,
    issue:
      e.currency !== "INR"
        ? "currency"
        : !e.settled || !e.settlement_id
          ? "unsettled"
          : e.type === "payment"
            ? e.credit - e.debit !== e.amount - e.fee
              ? "net_credit"
              : null
            : e.type === "refund"
              ? e.debit - e.credit !== e.amount + e.fee
                ? "net_debit"
                : null
              : "manual_review",
  }));
  return transaction(pool, async (client) => {
    await client.query(
      `INSERT INTO settlement_days(mode,day,checked_at,next_check) VALUES($1,$2,now(),now()+interval '1 day')
      ON CONFLICT(mode,day) DO UPDATE SET checked_at=now(),next_check=now()+interval '1 day'`,
      [mode, day],
    );
    await client.query(
      "UPDATE settlement_entries SET issue='missing_on_recheck' WHERE mode=$1 AND day=$2",
      [mode, day],
    );
    await client.query(
      `INSERT INTO settlement_entries(mode,day,entity_id,kind,settlement_id,amount,credit,debit,fee,issue)
      SELECT $1,$2,e.id,e.kind,e.settlement,e.amount,e.credit,e.debit,e.fee,coalesce(e.issue,
        CASE WHEN o.id IS NULL THEN 'unknown_reference'
        WHEN e.kind='payment' AND (p.amount<>e.amount OR p.status NOT IN ('captured','refunded') OR o.provider_order_id IS DISTINCT FROM e.order_id) THEN 'payment_mismatch'
        WHEN e.kind='refund' AND (f.amount<>e.amount OR f.status<>'processed' OR p.provider_payment_id IS DISTINCT FROM e.payment_id) THEN 'refund_mismatch' END)
      FROM jsonb_to_recordset($3::jsonb) e(id text,kind text,settlement text,amount bigint,credit bigint,debit bigint,fee bigint,issue text,order_id text,payment_id text)
      LEFT JOIN payment_refunds f ON e.kind='refund' AND f.id=e.id
      LEFT JOIN payments p ON p.provider_payment_id=CASE WHEN e.kind='payment' THEN e.id ELSE f.payment_id END
      LEFT JOIN orders o ON o.id=p.order_id AND o.mode=$1
      ON CONFLICT(mode,day,entity_id) DO UPDATE SET issue=excluded.issue,amount=excluded.amount,credit=excluded.credit,
      debit=excluded.debit,fee=excluded.fee,settlement_id=excluded.settlement_id`,
      [mode, day, JSON.stringify(facts)],
    );
    return entries.length;
  });
}

export async function dailySettlement(pool: Pool, mode: Mode, api: API) {
  await pool.query(
    `INSERT INTO settlement_days(mode,day)
    SELECT $1,(now() AT TIME ZONE 'Asia/Kolkata')::date-n FROM generate_series(1,7) n
    ON CONFLICT DO NOTHING`,
    [mode],
  );
  const result = await pool.query(
    `WITH due AS (SELECT day FROM settlement_days WHERE mode=$1 AND next_check<=now()
    AND (checked_at IS NULL OR day >= (now() AT TIME ZONE 'Asia/Kolkata')::date-7)
    ORDER BY next_check,day DESC FOR UPDATE SKIP LOCKED LIMIT 1)
    UPDATE settlement_days s SET next_check=now()+interval '30 minutes' FROM due
    WHERE s.day=due.day AND s.mode=$1 RETURNING to_char(s.day,'YYYY-MM-DD') AS day`,
    [mode],
  );
  if (result.rowCount)
    await reconcileSettlement(pool, mode, result.rows[0].day, api);
}
