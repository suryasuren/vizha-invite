import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { BackendError, type BackendConfig } from "../environment";
import {
  databaseIdentitySQL,
  databaseIdentityValues,
  assertDatabaseIdentity,
} from "../database/pool";
import { supportedWebhook } from "./webhook.js";

type WebhookEvent = {
  eventId: string;
  resourceId?: string | null;
  paymentId?: string;
  type: string;
  orderId: string | null;
  requiresRecord: boolean;
};
type WebhookLease = WebhookEvent & { token: string; attempts: number };

export async function enqueueWebhook(
  pool: Pool,
  event: WebhookEvent,
  raw: Uint8Array,
  config: BackendConfig,
) {
  if (event.resourceId && !event.orderId) {
    await assertDatabaseIdentity(pool, config);
    const match = await pool.query(
      "SELECT o.provider_order_id FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.provider_payment_id=$1 AND o.mode='test'",
      [event.paymentId],
    );
    if (!match.rowCount)
      throw new BackendError("Awaiting payment reference.", 503);
    event = { ...event, orderId: match.rows[0].provider_order_id };
  }
  if (!supportedWebhook(event)) return { received: true };
  const result = await pool.query(
    `INSERT INTO payment_webhook_inbox(event_id,payload_sha256,event_type,provider_order_id,requires_record${event.resourceId ? ",resource_id" : ""})
     SELECT $4,$5,$6,$7,$8${event.resourceId ? ",$9" : ""} FROM (${databaseIdentitySQL}) identity ON CONFLICT(event_id) DO UPDATE SET event_id=excluded.event_id
     WHERE payment_webhook_inbox.payload_sha256=excluded.payload_sha256 RETURNING event_id`,
    [
      ...databaseIdentityValues(config),
      event.eventId,
      createHash("sha256").update(raw).digest("hex"),
      event.type,
      event.orderId,
      event.requiresRecord,
      ...(event.resourceId ? [event.resourceId] : []),
    ],
  );
  if (!result.rowCount) {
    await assertDatabaseIdentity(pool, config);
    throw new BackendError("Webhook event identity mismatch.", 409);
  }
  return { received: true };
}

export async function claimWebhook(pool: Pool): Promise<WebhookLease | null> {
  await pool.query(
    `WITH expired AS (SELECT event_id FROM payment_webhook_inbox
      WHERE state='leased' AND lease_until<=now() ORDER BY lease_until,event_id
      FOR UPDATE SKIP LOCKED LIMIT 20)
     UPDATE payment_webhook_inbox q SET state=CASE WHEN attempts>=12 THEN 'dead' ELSE 'queued' END,
     lease_token=NULL,lease_until=NULL,failure_code='LEASE_EXPIRED',available_at=now()
     FROM expired WHERE q.event_id=expired.event_id`,
  );
  const { rows } = await pool.query(
    `WITH candidate AS (
      SELECT event_id FROM payment_webhook_inbox WHERE state='queued' AND available_at<=now() AND attempts<12
      ORDER BY available_at,event_id FOR UPDATE SKIP LOCKED LIMIT 1
    ) UPDATE payment_webhook_inbox q SET state='leased',attempts=q.attempts+1,lease_token=$1,
      lease_until=now()+interval '2 minutes'
      FROM candidate WHERE q.event_id=candidate.event_id
      RETURNING q.event_id AS "eventId",q.event_type AS type,q.provider_order_id AS "orderId",
      q.resource_id AS "resourceId",q.requires_record AS "requiresRecord",q.lease_token AS token,q.attempts`,
    [randomUUID()],
  );
  return rows[0] ?? null;
}

export async function finishWebhook(
  pool: Pool,
  lease: WebhookLease,
  succeeded: boolean,
) {
  const result = await pool.query(
    `UPDATE payment_webhook_inbox SET
      state=CASE WHEN $3 THEN 'processed' WHEN attempts>=12 THEN 'dead' ELSE 'queued' END,
      processed_at=CASE WHEN $3 THEN now() ELSE NULL END,
      available_at=CASE WHEN $3 THEN available_at ELSE now()+least(3600,30*power(2,attempts-1))*interval '1 second' END,
      failure_code=CASE WHEN $3 THEN NULL ELSE 'RECONCILIATION_FAILED' END,
      lease_token=NULL,lease_until=NULL
      WHERE event_id=$1 AND lease_token=$2 AND state='leased' AND lease_until>now()`,
    [lease.eventId, lease.token, succeeded],
  );
  return result.rowCount === 1;
}

export async function webhookInboxStatus(pool: Pool | PoolClient) {
  const { rows } = await pool.query<{
    state: "queued" | "leased" | "processed" | "dead";
    count: number;
    oldest_seconds: number;
  }>(`SELECT state,count(*)::integer AS count,
    coalesce(max(extract(epoch FROM now()-received_at)),0)::double precision AS oldest_seconds
    FROM payment_webhook_inbox GROUP BY state ORDER BY state`);
  return rows;
}

export async function processWebhookBatch(
  pool: Pool,
  processEvent: (event: WebhookEvent) => Promise<unknown>,
  signal: AbortSignal,
) {
  const result = { processed: 0, retried: 0, expired: 0 };
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      if (signal.aborted) return;
      const lease = await claimWebhook(pool);
      if (!lease) return;
      if (signal.aborted) {
        result.expired++;
        return;
      }
      let succeeded = false;
      try {
        await processEvent(lease);
        succeeded = true;
      } catch {}
      if (signal.aborted) {
        result.expired++;
        return;
      }
      if (!(await finishWebhook(pool, lease, succeeded))) result.expired++;
      else if (succeeded) result.processed++;
      else result.retried++;
    }),
  );
  return result;
}
