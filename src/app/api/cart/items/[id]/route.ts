import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { requireUser } from "@/server/auth/authorization";
import { mutateCartItem } from "@/server/commerce/cart";
import { apiError, readJSON, requireOrigin } from "@/server/http";
import { limitOperation } from "@/server/request-limits";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
async function update(
  request: Request,
  context: Context,
  method: "PUT" | "DELETE",
) {
  try {
    const { pool, user, config } = await requireUser(request.headers, true);
    requireOrigin(request, config);
    await limitOperation(pool, config, "cart:write", user.id);
    const { id } = await context.params;
    return contractJSON(
      "cart",
      await mutateCartItem(
        pool,
        user.id,
        id,
        method,
        await readJSON(request, 4 * 1024 * 1024),
      ),
    );
  } catch (error) {
    return apiError(error);
  }
}
export const PUT = observed(
  "cart.item.write",
  (request: Request, context: Context) => update(request, context, "PUT"),
);
export const DELETE = observed(
  "cart.item.remove",
  (request: Request, context: Context) => update(request, context, "DELETE"),
);
