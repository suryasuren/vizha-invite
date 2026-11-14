import { handlePayment } from "@/server/payments/http";
export const runtime = "nodejs";
export function POST(request) {
  return handlePayment(request, "webhook");
}
