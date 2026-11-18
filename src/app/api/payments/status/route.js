import { observed } from "@/server/observability";
import { handlePayment } from "@/server/payments/http";
export const runtime = "nodejs";
export const POST = observed("payments.status", (request) => {
  return handlePayment(request, "status");
});
