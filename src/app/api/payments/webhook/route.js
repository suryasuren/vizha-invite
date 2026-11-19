import { observed } from "@/server/observability-next";
import { handlePaymentWebhook } from "@/server/payments/webhook-http";
export const runtime = "nodejs";
export const POST = observed("payments.webhook", handlePaymentWebhook);
