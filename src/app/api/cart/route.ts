import { requireUser } from "@/server/auth/authorization";
import { getCart, saveCart } from "@/server/commerce/cart";
import { privateJSON, apiError, readJSON, requireOrigin } from "@/server/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const { pool, user } = await requireUser(request.headers, true);
    return privateJSON(await getCart(pool, user.id));
  } catch (error) {
    return apiError(error);
  }
}
export async function PUT(request: Request) {
  try {
    const { pool, user, config } = await requireUser(request.headers, true);
    requireOrigin(request, config);
    return privateJSON(
      await saveCart(pool, user.id, await readJSON(request, 4 * 1024 * 1024)),
    );
  } catch (error) {
    return apiError(error);
  }
}
