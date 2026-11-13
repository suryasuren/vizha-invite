// Server/worker only. Never import into a client component.
import { attachmentBudget, deliverySettings, mailbox } from "./config.js";

export function createResendSender(env = process.env, request = fetch) {
  const config = deliverySettings(env);
  if (config.errors.length) throw new Error(config.errors.join(" "));
  const { mode, from, testEmail, apiKey, replyTo } = config;
  return async function send(message, idempotencyKey) {
    if (!idempotencyKey || idempotencyKey.length > 256)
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
    const response = await request("https://api.resend.com/emails", {
      method: "POST",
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
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      const error = new Error(
        `Email provider rejected the request (HTTP ${response.status}).`,
      );
      error.status = response.status;
      error.retryable = response.status === 429 || response.status >= 500;
      // Do not log recipient, attachment data, secrets or raw provider response.
      throw error;
    }
    const result = await response.json();
    if (typeof result.id !== "string" || !result.id)
      throw new Error("Email provider did not return a message ID.");
    return { id: result.id, status: "accepted" }; // Accepted is not delivered.
  };
}
