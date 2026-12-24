import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { requireUser } from "@/server/auth/authorization";
import { purchaseHistory } from "@/server/commerce/orders";
import { apiError } from "@/server/http";
import { orderParameters } from "@/server/query";
export const runtime = "nodejs";
export const GET = observed("orders.read", async (request: Request) => {
  try {
    const { page, status, q } = orderParameters(
      new URL(request.url).searchParams,
    );
    const { pool, user } = await requireUser(
      request.headers,
      true,
      "orders:read",
    );
    return contractJSON(
      "orders",
      await purchaseHistory(pool, user.id, page, { status, q }),
    );
  } catch (error) {
    return apiError(error);
  }
});
