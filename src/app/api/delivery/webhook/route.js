import { observed } from "@/server/observability-next";
import { handleDeliveryWebhook } from "@/server/delivery/webhook";

export const runtime = "nodejs";
export const POST = observed("delivery.webhook", handleDeliveryWebhook);
