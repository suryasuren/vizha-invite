import type { Pool } from "pg";
import { digest, templateStorage } from "./storage";
import type { BackendConfig } from "../environment";
import { requireAdmin } from "./authorization";
export async function derivedAssetBytes(
  pool: Pool,
  config: BackendConfig,
  id: string,
  hash: string,
  allowDraft = false,
) {
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9]{64}$/.test(hash)) return null;
  const row = (
    await pool.query(
      `SELECT u.storage_scope,u.preparation FROM admin_template_uploads u WHERE u.id=$1 AND u.state='complete' AND ($3::boolean OR EXISTS(SELECT 1 FROM product_template_revisions r WHERE r.product_id=u.product_id AND r.assets ? $2))`,
      [id, hash, allowDraft],
    )
  ).rows[0];
  // Card images of translations under review are visible to admins only,
  // until publishing moves the approved ones into the template's assets.
  const asset =
    row?.preparation?.assets?.[hash] ??
    (allowDraft ? row?.preparation?.translationAssets?.[hash] : undefined);
  if (!asset || asset.uploadId !== id || asset.sha256 !== hash) return null;
  const storage = templateStorage(config);
  try {
    if (
      storage.scope !== row.storage_scope ||
      storage.scope !== asset.storageScope
    )
      throw Error("Artwork storage configuration mismatch");
    const body = await storage.readDerived(id, hash);
    if (body.length !== asset.bytes || digest(body) !== hash)
      throw Error("Artwork integrity mismatch");
    return { body, mimeType: "image/webp", bytes: body.length, sha256: hash };
  } finally {
    storage.close();
  }
}
export async function derivedAssetResponse(
  request: Request,
  path: string[],
  pool: Pool,
  config: BackendConfig,
) {
  if (path.length !== 3 || !/^([a-f0-9]{64})\.webp$/.test(path[2]))
    return new Response(null, { status: 404 });
  const hash = path[2].slice(0, -5),
    id = path[1];
  let asset = await derivedAssetBytes(pool, config, id, hash);
  const isPublic = !!asset;
  if (!asset) {
    try {
      await requireAdmin(request.headers, "read");
    } catch {
      return new Response(null, { status: 404 });
    }
    asset = await derivedAssetBytes(pool, config, id, hash, true);
  }
  if (!asset) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(asset.body), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": isPublic
        ? "public, max-age=31536000, immutable"
        : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
