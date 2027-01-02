import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { contractJSON, requestSchemas } from "../api/contracts.js";
import { backendConfig, BackendError } from "../environment";
import { apiError } from "../http";
import {
  decodeJSONBody,
  readRequestBody,
  RequestBodyError,
} from "../request-body.js";
import { readyBackend } from "../runtime";
import { mailbox } from "./config.js";

const outcomes = new Map([
  ["email.delivered", "delivered"],
  ["email.delivery_delayed", "delayed"],
  ["email.bounced", "bounced"],
  ["email.failed", "failed"],
  ["email.suppressed", "suppressed"],
]);

// Svix signs the exact bytes, including whitespace. The signing timestamp is
// per attempt, independent of when Resend originally recorded the outcome.
function verify(headers: Headers, body: Buffer, secret: string) {
  const id = headers.get("svix-id") || "";
  const timestamp = headers.get("svix-timestamp") || "";
  const signatures = headers.get("svix-signature") || "";
  if (
    !/^[A-Za-z0-9_-]{1,128}$/.test(id) ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300 ||
    signatures.length > 1024
  )
    return false;
  const expected = createHmac("sha256", Buffer.from(secret.slice(6), "base64"))
    .update(id + "." + timestamp + ".")
    .update(body)
    .digest("base64");
  return signatures.split(" ").some((entry) => {
    const candidate = Buffer.from(entry);
    const signed = Buffer.from("v1," + expected);
    return (
      candidate.length === signed.length && timingSafeEqual(candidate, signed)
    );
  });
}

export async function handleDeliveryWebhook(request: Request) {
  try {
    const { environment } = backendConfig();
    const secret =
      process.env[environment.toUpperCase() + "_RESEND_WEBHOOK_SECRET"]?.trim();
    const other = environment === "staging" ? "PRODUCTION" : "STAGING";
    if (
      !secret ||
      !/^whsec_[A-Za-z0-9+/]{24,128}={0,2}$/.test(secret) ||
      secret === process.env[other + "_RESEND_WEBHOOK_SECRET"]?.trim()
    )
      throw new BackendError("Email tracking is unavailable.");
    const raw = await readRequestBody(request, 65536);
    if (!verify(request.headers, raw, secret))
      throw new BackendError("Invalid webhook signature.", 401);

    const input = requestSchemas.resendEvent.safeParse(decodeJSONBody(raw));
    if (!input.success) throw new BackendError("Invalid email event.", 400);
    const event = input.data;
    const outcome = outcomes.get(event.type);
    const recipient = mailbox(event.data.to[0]);
    if (!recipient || event.data.to.length !== 1)
      throw new BackendError("Expected one email recipient.", 400);
    if (outcome) {
      // The webhook can arrive before the worker commits acceptance. Keep one
      // opaque receipt per message and recipient, never the subject or address.
      const key = createHash("sha256")
        .update(event.data.email_id.toLowerCase() + ":" + recipient)
        .digest("hex");
      const { pool } = await readyBackend();
      // Only accepted jobs join these receipts. The send queue is untouched,
      // so even a late bounce or replay cannot trigger a second invitation.
      await pool.query(
        `INSERT INTO object_store(store,key,value,updated_at)
         VALUES ('resend-outcomes',$1,$2,$3::timestamptz)
         ON CONFLICT (store,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at
         WHERE (object_store.value='delayed' AND excluded.value<>'delayed') OR
           ((object_store.value='delayed')=(excluded.value='delayed') AND
            (excluded.updated_at,excluded.value<>'delivered') >
            (object_store.updated_at,object_store.value<>'delivered'))`,
        [key, outcome, event.created_at],
      );
    }
    return contractJSON("webhook", { received: true });
  } catch (error) {
    if (error instanceof RequestBodyError)
      return apiError(new BackendError(error.message, error.status));
    return apiError(error);
  }
}
