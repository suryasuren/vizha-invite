import { readyBackend } from "@/server/runtime";
import { publicCatalogue } from "@/server/commerce/catalogue";
import { BackendError } from "@/server/environment";
import { apiError } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const page = Number(params.get("page") || 1);
    const category = params.get("category") || undefined;
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 10000 ||
      (category && !/^[a-z][a-z0-9-]{1,79}$/.test(category))
    )
      throw new BackendError("Invalid catalogue filter.", 400);
    const { pool } = await readyBackend();
    const [catalogue, types, categories] = await Promise.all([
      publicCatalogue(pool, page, category),
      pool.query(
        "SELECT id,code,name,description,status FROM product_types WHERE status<>'archived' ORDER BY sort_order,code",
      ),
      pool.query(
        "SELECT id,slug,name,description FROM product_categories WHERE status='active' ORDER BY sort_order,slug",
      ),
    ]);
    return Response.json(
      { ...catalogue, productTypes: types.rows, categories: categories.rows },
      {
        headers: {
          "Cache-Control": "public, max-age=30",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (error) {
    return apiError(error);
  }
}
