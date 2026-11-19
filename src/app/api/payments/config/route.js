import { observed } from "@/server/observability-next";
import { handlePayment } from "@/server/payments/http";
export const runtime = "nodejs";
export const GET = observed("payments.config", (request) => {
  return handlePayment(request, "config");
});
