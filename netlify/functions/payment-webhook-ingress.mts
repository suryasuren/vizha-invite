import { observedNative } from "../../src/server/operations/native";
import { handlePaymentWebhook } from "../../src/server/payments/webhook-http";

const ingress = observedNative("payments.webhook", handlePaymentWebhook);
export default async function paymentWebhookIngress(
  request: Request,
  context?: Parameters<ReturnType<typeof observedNative>>[1],
) {
  const response = await ingress(request, context);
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
