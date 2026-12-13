import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { requireUser } from "@/server/auth/authorization";
import { purchaseHistory } from "@/server/commerce/orders";
import { apiError } from "@/server/http";
import { pageParameter } from "@/server/query";
export const runtime = "nodejs";
export const GET = observed("orders.read", async (request: Request) => {
  try {
    const page = pageParameter(new URL(request.url).searchParams);
    const { pool, user } = await requireUser(
      request.headers,
      true,
      "orders:read",
    );
    return contractJSON("orders", await purchaseHistory(pool, user.id, page));
  } catch (error) {
    return apiError(error);
  }
});
