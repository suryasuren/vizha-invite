import { derivedAssetResponse } from "@/server/admin/derived-assets";
import { readTemplateFont } from "@/server/catalogue-presentation.js";
import { qualityAsset } from "@/server/quality-assets";
import { websiteAssetResponse } from "@/server/website-assets.js";
import { backend } from "@/server/runtime";
import { assertDatabaseIdentity } from "@/server/database/pool";
import { apiError } from "@/server/http";
import {
  catalogueAliasResponse,
  catalogueAliasTarget,
} from "@/server/catalogue-asset-alias.js";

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
    const { pool, config } = backend();
    const verify = () => assertDatabaseIdentity(pool, config);
    if (path[0] === "admin-templates") {
      await verify();
      return derivedAssetResponse(request, path, pool, config);
    }
    if (path[0] === "template-fonts") {
      await verify();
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
    const target = await catalogueAliasTarget(
      pool,
      "/assets/" + path.join("/"),
      verify,
    );
    const ref =
      process.env[`${config.environment.toUpperCase()}_SUPABASE_PROJECT_REF`];
    return catalogueAliasResponse(target, ref, request);
  } catch (error) {
    return apiError(error);
  }
}
