import { handlePayment } from "@/server/payments/http";
export const runtime = "nodejs";
export function GET(request) {
  return handlePayment(request, "config");
}
