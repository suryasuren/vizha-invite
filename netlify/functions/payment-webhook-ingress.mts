import { observed } from "../../src/server/observability.js";
import { handlePaymentWebhook } from "../../src/server/payments/webhook-http";

const ingress = observed("payments.webhook", handlePaymentWebhook);
export default async function paymentWebhookIngress(request: Request) {
  const response = await ingress(request);
  response.headers.set(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'none'",
  );
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(), microphone=()");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = { path: "/api/payments/webhook/" };
