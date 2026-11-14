import { requireUser } from "@/server/auth/authorization";
import { mutateCartItem } from "@/server/commerce/cart";
import { privateJSON, apiError, readJSON, requireOrigin } from "@/server/http";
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
    const { id } = await context.params;
    return privateJSON(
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
export const PUT = (request: Request, context: Context) =>
  update(request, context, "PUT");
export const DELETE = (request: Request, context: Context) =>
  update(request, context, "DELETE");
