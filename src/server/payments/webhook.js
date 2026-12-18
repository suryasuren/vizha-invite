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
  if (
    orderId != null &&
    (typeof orderId !== "string" || !/^order_[A-Za-z0-9]+$/.test(orderId))
  )
    throw new PaymentError("Invalid order reference.");
  const resource = event.event.startsWith("refund.")
    ? "refund"
    : event.event.startsWith("payment.dispute.")
      ? "dispute"
      : null;
  const resourceId = resource && event.payload?.[resource]?.entity?.id;
  if (
    resource &&
    (typeof resourceId !== "string" ||
      !(
        resource === "refund"
          ? /^rfnd_[A-Za-z0-9]{1,80}$/
          : /^disp_[A-Za-z0-9]{1,80}$/
      ).test(resourceId))
  )
    throw new PaymentError("Invalid financial reference.");
  const paymentId = resource && event.payload?.[resource]?.entity?.payment_id;
  if (
    resource &&
    !orderId &&
    (typeof paymentId !== "string" ||
      !/^pay_[A-Za-z0-9]{1,80}$/.test(paymentId))
  )
    throw new PaymentError("Missing payment reference.");
  return {
    ...(resource && !orderId && { paymentId }),
    ...(resourceId && { resourceId }),
    eventId,
    type: event.event,
    orderId:
      typeof orderId === "string" && /^order_[A-Za-z0-9]+$/.test(orderId)
        ? orderId
        : null,
    requiresRecord:
      Boolean(resource) ||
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
    "payment.authorized",
    "refund.created",
    "refund.processed",
    "refund.failed",
    "refund.speed_changed",
    "payment.dispute.created",
    "payment.dispute.won",
    "payment.dispute.lost",
    "payment.dispute.closed",
    "payment.dispute.under_review",
    "payment.dispute.action_required",
  ].includes(event.type);
