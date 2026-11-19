import { createHash } from "node:crypto";
import manifest from "./website-assets.json" with { type: "json" };

export const websiteAssetOrigin = "https://assets.vizhainvites.com";

export function websiteAsset(pathname) {
  return Object.hasOwn(manifest, pathname) ? manifest[pathname] : null;
}

/** Fetch only a checked-in immutable object; never follow an origin redirect. */
export async function readWebsiteAsset(
  pathname,
  { signal, fetchImpl = fetch } = {},
) {
  const asset = websiteAsset(pathname);
  if (!asset) throw Error("Unknown website asset");
  const response = await fetchImpl(`${websiteAssetOrigin}/${asset.key}`, {
    redirect: "error",
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
      : AbortSignal.timeout(20000),
  });
  if (
    !response.ok ||
    response.headers.get("content-type")?.split(";")[0] !== asset.mimeType
  ) {
    await response.body?.cancel();
    throw Error("Website asset unavailable");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > asset.bytes) throw Error("Website asset size mismatch");
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks);
  if (
    size !== asset.bytes ||
    createHash("sha256").update(body).digest("hex") !== asset.sha256
  )
    throw Error("Website asset checksum mismatch");
  return body;
}

export async function websiteAssetResponse(pathname, request) {
  const asset = websiteAsset(pathname);
  if (!asset) return null;
  const headers = {
    "Content-Type": asset.mimeType,
    "Cache-Control":
      "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800",
    ETag: `"${asset.sha256}"`,
    "X-Content-Type-Options": "nosniff",
    "X-Asset-Storage": "r2",
  };
  if (request.headers.get("if-none-match") === headers.ETag)
    return new Response(null, { status: 304, headers });
  try {
    const body = await readWebsiteAsset(pathname, { signal: request.signal });
    return new Response(body, {
      headers: { ...headers, "Content-Length": String(body.length) },
    });
  } catch {
    return new Response("Asset temporarily unavailable", {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": "30",
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }
}
