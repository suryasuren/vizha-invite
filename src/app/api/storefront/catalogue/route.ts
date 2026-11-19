import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { readyBackend } from "@/server/runtime";
import { storefrontCatalogue } from "@/server/commerce/catalogue";
import { pageParameter } from "@/server/query";
import { apiError } from "@/server/http";
import { limitOperation, trustedClientAddress } from "@/server/request-limits";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed(
  "storefront.catalogue",
  async (request: Request) => {
    try {
      const page = pageParameter(new URL(request.url).searchParams);
      const { pool, config } = await readyBackend();
      await limitOperation(
        pool,
        config,
        "catalogue:read",
        trustedClientAddress(request, config.local),
      );
      return contractJSON(
        "storefront",
        await storefrontCatalogue(pool, page),
        200,
        { "Cache-Control": "no-store" },
      );
    } catch (error) {
      return apiError(error);
    }
  },
);
