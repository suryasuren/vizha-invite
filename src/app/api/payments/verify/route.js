import { observed } from "@/server/observability-next";
import { handlePayment } from "@/server/payments/http";
export const runtime = "nodejs";
export const POST = observed("payments.verify", (request) => {
  return handlePayment(request, "verify");
});
