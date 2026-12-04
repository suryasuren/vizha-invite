import { derivedAssetResponse } from "@/server/admin/derived-assets";
import { readTemplateFont } from "@/server/catalogue-presentation.js";
import { qualityAsset } from "@/server/quality-assets";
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
    const fixture = await qualityAsset("/assets/" + path.join("/"), request);
    if (fixture) return fixture;
    const stored = await websiteAssetResponse(
      "/assets/" + path.join("/"),
      request,
    );
    if (stored) return stored;
    const { pool, config } = await readyBackend();
    if (path[0] === "admin-templates")
      return derivedAssetResponse(request, path, pool, config);
    if (path[0] === "template-fonts") {
      const font = await readTemplateFont("/assets/" + path.join("/"), pool);
      return font
        ? new Response(font, {
            headers: {
              "Content-Type": "font/woff2",
              "Cache-Control": "public, max-age=31536000, immutable",
              "X-Content-Type-Options": "nosniff",
            },
          })
        : new Response(null, { status: 404 });
    }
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
