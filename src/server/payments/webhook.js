import { PaymentError } from "./config.js";
import { validSignature } from "./razorpay.js";
import { decodeJSONBody } from "../request-body.js";
import { requestSchemas } from "../api/contracts.js";

export function authenticateWebhook(raw, signature, eventId, secrets) {
  if (!secrets.length)
    throw new PaymentError("Webhook is not configured.", 503);
  if (!secrets.some((secret) => validSignature(raw, signature, secret)))
    throw new PaymentError("Invalid webhook signature.", 400);
  if (typeof eventId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(eventId))
    throw new PaymentError("Missing webhook event ID.");
  let event;
  try {
    event = decodeJSONBody(raw);
  } catch {
    throw new PaymentError("Invalid event.");
  }
  if (!requestSchemas.webhook.safeParse(event).success)
    throw new PaymentError("Invalid event.");
  const orderId =
    event.payload?.payment?.entity?.order_id ||
    event.payload?.order?.entity?.id;
  return {
    eventId,
    type: event.event,
    orderId:
      typeof orderId === "string" && /^order_[A-Za-z0-9]+$/.test(orderId)
        ? orderId
        : null,
    requiresRecord:
      event.payload?.order?.entity?.notes?.integration === "vizha-test" ||
      event.payload?.payment?.entity?.notes?.integration === "vizha-test",
  };
}

export const supportedWebhook = (event) =>
  event.orderId &&
  [
    "payment.captured",
    "payment.failed",
    "order.paid",
    "refund.processed",
  ].includes(event.type);
