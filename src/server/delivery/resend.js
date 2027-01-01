import { attachmentBudget, deliverySettings, mailbox } from "./config.js";
import { readRequestBody } from "../request-body.js";

export class DeliveryRejection extends Error {
  constructor(status) {
    super(`Email provider rejected the request (HTTP ${status}).`);
    this.status = status;
    this.retryable = status === 429;
  }
}

export function createResendSender(env = process.env, request = fetch) {
  const config = deliverySettings(env);
  if (config.errors.length) throw new Error(config.errors.join(" "));
  const { mode, from, testEmail, apiKey, replyTo } = config;
  return async function send(message, idempotencyKey, signal) {
    if (
      typeof idempotencyKey !== "string" ||
      !/^[a-zA-Z0-9_/-]{1,256}$/.test(idempotencyKey)
    )
      throw new Error("A stable delivery idempotency key is required.");
    const recipient = mailbox(message.to);
    if (!recipient) throw new Error("A valid delivery recipient is required.");
    if (mode === "test" && recipient !== testEmail)
      throw new Error(
        "Test mode can only send to RESEND_TEST_EMAIL; customer delivery is disabled.",
      );
    if (
      (message.attachments || []).reduce(
        (sum, file) => sum + (file.content?.length || 0),
        0,
      ) > attachmentBudget
    )
      throw new Error(
        "Email attachments exceed the configured delivery size budget.",
      );
    const deadline = AbortSignal.timeout(30000);
    const cancellation = signal
      ? AbortSignal.any([signal, deadline])
      : deadline;
    cancellation.throwIfAborted();
    const response = await request("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [recipient],
        subject: message.subject,
        html: message.html,
        text: message.text,
        attachments: message.attachments,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
      signal: cancellation,
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      // Timeouts, conflicts and server failures may follow provider acceptance.
      if ([400, 401, 403, 404, 413, 422, 429].includes(response.status))
        throw new DeliveryRejection(response.status);
      const error = new Error(
        `Email provider rejected the request (HTTP ${response.status}).`,
      );
      error.status = response.status;
      error.retryable = response.status === 429 || response.status >= 500;
      throw error;
    }
    let result;
    try {
      const body = await readRequestBody(
        {
          headers: response.headers,
          body: response.body,
          signal: cancellation,
        },
        64 * 1024,
      );
      result = JSON.parse(body.toString("utf8"));
    } catch {
      throw new Error("Email provider acknowledgement could not be verified.");
    }
    if (
      typeof result?.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(result.id)
    )
      throw new Error("Email provider did not return a message ID.");
    return { id: result.id, status: "accepted" };
  };
}
