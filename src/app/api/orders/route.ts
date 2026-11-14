import { requireUser } from "@/server/auth/authorization";
import { purchaseHistory } from "@/server/commerce/orders";
import { privateJSON, apiError } from "@/server/http";
import { BackendError } from "@/server/environment";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const page = Number(new URL(request.url).searchParams.get("page") || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000)
      throw new BackendError("Invalid page.", 400);
    const { pool, user } = await requireUser(request.headers, true);
    return privateJSON(await purchaseHistory(pool, user.id, page));
  } catch (error) {
    return apiError(error);
  }
}
