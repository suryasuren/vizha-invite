import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { validatePersonalization } from "../../lib/invitation-document.js";
import { DeliveryRejection } from "./resend.js";
import { mailbox } from "./config.js";
import { verifyDeliveryFiles } from "./verify-files.js";
import { validateDeliveryPayload } from "./payload-store.js";
import {
  deliveryEligibility,
  deliveryProduct,
  claimDeliveryJob,
  beginDeliverySend,
  acceptDeliverySend,
  failDeliveryPreparation,
  holdUncertainDelivery,
  recordDeliveryRejection,
} from "./jobs";

type Invitation = {
  id: string;
  design: number;
  name: string;
  language: string;
  origin: string;
  document?: Record<string, unknown>;
  videoId?: string;
  fields?: Record<string, string>;
  fontStyle?: string;
  basic?: Record<string, unknown>;
};
type DeliveryTask = {
  order: {
    id: string;
    number: string;
    customer: { name: string; email: string };
  };
  item: Invitation;
  product: {
    id: number;
    name: string;
    format: "digital-e-invitation" | "video-invitation";
    videoId: string | null;
  };
};
type Message = {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments: { filename: string; content: string; content_type: string }[];
};
type Dependencies = {
  testRecipient?: string;
  payloads: {
    get: (
      jobId: string,
    ) => Promise<{ itemId: string; message: Message } | null>;
    insert: (
      jobId: string,
      payload: { itemId: string; message: Message },
    ) => Promise<boolean>;
  };
  prepare: (
    task: DeliveryTask,
    signal: AbortSignal,
  ) => Promise<{ itemId: string; message: Message }>;
  send: (
    message: Message,
    key: string,
    signal: AbortSignal,
  ) => Promise<{ id: string }>;
};

export async function processDeliveryJob(
  pool: Pool,
  dependencies: Dependencies,
  signal?: AbortSignal,
) {
  if (signal?.aborted) return { status: "stopped" as const };
  const lease = await claimDeliveryJob(pool, 900, dependencies.testRecipient);
  if (!lease) return { status: "idle" as const };
  let requesting = false;
  const preparation = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;
  try {
    signal?.throwIfAborted();
    const { rows } = await pool.query(
      `SELECT o.id,o.receipt,o.billing_snapshot,i.snapshot,i.product_id,i.product_name,
              dt.code AS format,dp.video_publication_id AS video_id
       FROM delivery_jobs j JOIN order_items i ON i.id=j.order_item_id JOIN orders o ON o.id=i.order_id
       ${deliveryProduct}
       WHERE j.id=$1 AND j.lease_token=$2 AND j.state='leased' AND j.lease_until>now()
         AND ${deliveryEligibility("$3")}`,
      [lease.id, lease.token, lease.testRecipient],
    );
    const row = rows[0];
    if (!row) {
      await failDeliveryPreparation(pool, lease);
      return { status: "lease-lost" as const, jobId: lease.id };
    }
    const email = mailbox(row.billing_snapshot?.email);
    const name = row.billing_snapshot?.name;
    if (!email || typeof name !== "string" || !name.trim() || !row.snapshot)
      throw Error("Incomplete immutable delivery snapshot.");
    const item =
      row.format === "video-invitation"
        ? ({ ...row.snapshot, id: lease.itemId } as Invitation)
        : (validatePersonalization({
            ...row.snapshot,
            id: lease.itemId,
          }) as Invitation);
    if (
      item.origin === "video" &&
      (!item.videoId || !item.fields || typeof item.fields !== "object")
    )
      throw Error("Incomplete immutable video delivery snapshot.");
    if (item.design !== row.product_id)
      throw Error("Delivery design mismatch.");
    const task: DeliveryTask = {
      order: { id: row.id, number: row.receipt, customer: { name, email } },
      item,
      product: {
        id: row.product_id,
        name: row.product_name,
        format: row.format,
        videoId: row.video_id,
      },
    };
    const cancelled = new Promise<never>((_, reject) => {
      stop = () => {
        preparation.abort();
        reject(Error("Delivery worker stopped."));
      };
      signal?.addEventListener("abort", stop, { once: true });
      if (signal?.aborted) stop();
    });
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => {
          preparation.abort();
          reject(Error("Delivery preparation timed out."));
        },
        row.format === "video-invitation" ? 840000 : 90000,
      );
    });
    const prepare = async () => {
      const existing = await dependencies.payloads.get(lease.id);
      if (existing) return existing;
      const prepared = await dependencies.prepare(task, preparation.signal);
      if (
        prepared.itemId !== lease.itemId ||
        mailbox(prepared.message.to) !== email
      )
        throw Error("Delivery recipient or invitation mismatch.");
      validateDeliveryPayload(prepared);
      verifyDeliveryFiles(row.format, prepared.message, lease.itemId);
      preparation.signal.throwIfAborted();
      await dependencies.payloads.insert(lease.id, prepared);
      const stored = await dependencies.payloads.get(lease.id);
      if (!stored) throw Error("Prepared delivery was not durably stored.");
      return stored;
    };
    const delivery = await Promise.race([prepare(), timeout, cancelled]);
    clearTimeout(timer);
    if (
      delivery.itemId !== lease.itemId ||
      mailbox(delivery.message.to) !== email
    )
      throw Error("Delivery recipient or invitation mismatch.");
    validateDeliveryPayload(delivery);
    verifyDeliveryFiles(row.format, delivery.message, lease.itemId);
    preparation.signal.throwIfAborted();
    const digest = createHash("sha256")
      .update(JSON.stringify(delivery.message))
      .digest("hex");
    if (!(await beginDeliverySend(pool, lease, digest))) {
      await failDeliveryPreparation(pool, lease);
      return { status: "lease-lost" as const, jobId: lease.id };
    }
    requesting = true;
    const sendTimeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        preparation.abort();
        reject(Error("Delivery send timed out."));
      }, 30000);
    });
    const result = await Promise.race([
      dependencies.send(
        delivery.message,
        `invitation-job/${lease.id}`,
        preparation.signal,
      ),
      sendTimeout,
      cancelled,
    ]);
    if (!(await acceptDeliverySend(pool, lease, result.id))) {
      await holdUncertainDelivery(pool, lease);
      return { status: "needs-reconciliation" as const, jobId: lease.id };
    }
    return { status: "accepted" as const, jobId: lease.id };
  } catch (error) {
    if (requesting && error instanceof DeliveryRejection) {
      await recordDeliveryRejection(pool, lease, error.retryable);
      return {
        status:
          error.retryable && lease.attempts < 5
            ? ("rate-limited" as const)
            : ("rejected" as const),
        jobId: lease.id,
      };
    }
    if (requesting) await holdUncertainDelivery(pool, lease);
    else await failDeliveryPreparation(pool, lease);
    return {
      status: requesting
        ? ("needs-reconciliation" as const)
        : lease.attempts >= 5
          ? ("dead" as const)
          : ("preparation-failed" as const),
      jobId: lease.id,
    };
  } finally {
    clearTimeout(timer);
    if (stop) signal?.removeEventListener("abort", stop);
    preparation.abort();
  }
}
