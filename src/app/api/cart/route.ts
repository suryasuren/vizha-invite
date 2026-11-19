import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { requireUser } from "@/server/auth/authorization";
import { getCart, saveCart } from "@/server/commerce/cart";
import { apiError, readJSON, requireOrigin } from "@/server/http";
import { limitOperation } from "@/server/request-limits";
export const runtime = "nodejs";
export const GET = observed("cart.read", async (request: Request) => {
  try {
    const { pool, user, config } = await requireUser(request.headers, true);
    await limitOperation(pool, config, "cart:read", user.id);
    return contractJSON("cart", await getCart(pool, user.id));
  } catch (error) {
    return apiError(error);
  }
});
export const PUT = observed("cart.replace", async (request: Request) => {
  try {
    const { pool, user, config } = await requireUser(request.headers, true);
    requireOrigin(request, config);
    await limitOperation(pool, config, "cart:write", user.id);
    return contractJSON(
      "cartWrite",
      await saveCart(pool, user.id, await readJSON(request, 4 * 1024 * 1024)),
    );
  } catch (error) {
    return apiError(error);
  }
});
