import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { readyBackend } from "@/server/runtime";
import {
  storefrontCatalogue,
  storefrontSummary,
} from "@/server/commerce/catalogue";
import { storefrontParameters } from "@/server/query";
import { apiError } from "@/server/http";
import { limitOperation, trustedClientAddress } from "@/server/request-limits";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed(
  "storefront.catalogue",
  async (request: Request) => {
    try {
      const { page, summary, design } = storefrontParameters(
        new URL(request.url).searchParams,
      );
      const { pool, config } = await readyBackend();
      await limitOperation(
        pool,
        config,
        "catalogue:read",
        trustedClientAddress(request, config.local),
      );
      return contractJSON(
        "storefront",
        summary
          ? await storefrontSummary(pool, page)
          : await storefrontCatalogue(
              pool,
              page,
              design === undefined ? undefined : [design],
            ),
        200,
        { "Cache-Control": "no-store" },
      );
    } catch (error) {
      return apiError(error);
    }
  },
);
