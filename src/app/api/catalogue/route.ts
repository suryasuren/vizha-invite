import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { readyBackend } from "@/server/runtime";
import { publicCatalogue } from "@/server/commerce/catalogue";
import { pageParameter, categoryParameter } from "@/server/query";
import { apiError } from "@/server/http";
import { limitOperation, trustedClientAddress } from "@/server/request-limits";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed("catalogue.read", async (request: Request) => {
  let response: Response;
  try {
    const params = new URL(request.url).searchParams;
    const page = pageParameter(params);
    const category = categoryParameter(params);
    const { pool, config } = await readyBackend();
    await limitOperation(
      pool,
      config,
      "catalogue:read",
      trustedClientAddress(request, config.local),
    );
    const [catalogue, types, categories] = await Promise.all([
      publicCatalogue(pool, page, category),
      pool.query(
        "SELECT id,code,name,description,status FROM product_types WHERE status<>'archived' ORDER BY sort_order,code",
      ),
      pool.query(
        "SELECT id,slug,name,description FROM product_categories WHERE status='active' ORDER BY sort_order,slug",
      ),
    ]);
    response = contractJSON(
      "catalogue",
      { ...catalogue, productTypes: types.rows, categories: categories.rows },
      200,
      { "Cache-Control": "public, max-age=30" },
    );
  } catch (error) {
    response = apiError(error);
  }
  // The Netlify Next adapter otherwise varies only on its own query parameters.
  // Include duplicates and malformed values so cached success cannot hide rejection.
  response.headers.set("Netlify-Vary", "query");
  return response;
});
