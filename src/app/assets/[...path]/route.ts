import { websiteAssetResponse } from "@/server/website-assets.js";
import { readyBackend } from "@/server/runtime";
import { apiError } from "@/server/http";
import { catalogueAliasResponse } from "@/server/catalogue-asset-alias.js";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params;
    if (path.some((part) => !/^[\w.-]+$/.test(part)))
      return new Response(null, { status: 404 });
    const stored = await websiteAssetResponse(
      "/assets/" + path.join("/"),
      request,
    );
    if (stored) return stored;
    const { pool, config } = await readyBackend();
    const result = await pool.query(
      "SELECT target_url FROM catalogue_asset_aliases WHERE path=$1",
      ["/assets/" + path.join("/")],
    );
    const target = result.rows[0]?.target_url;
    const ref =
      process.env[`${config.environment.toUpperCase()}_SUPABASE_PROJECT_REF`];
    return catalogueAliasResponse(target, ref, request);
  } catch (error) {
    return apiError(error);
  }
}
