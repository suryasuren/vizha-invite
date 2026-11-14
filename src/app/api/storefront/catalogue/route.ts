import { readyBackend } from "@/server/runtime";
import { storefrontCatalogue } from "@/server/commerce/catalogue";
import { BackendError } from "@/server/environment";
import { apiError } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const page = Number(new URL(request.url).searchParams.get("page") || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000)
      throw new BackendError("Invalid catalogue page.", 400);
    const { pool } = await readyBackend();
    return Response.json(await storefrontCatalogue(pool, page), {
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
