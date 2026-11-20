import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import manifest from "./website-assets.json" with { type: "json" };

export const websiteAssetOrigin = "https://assets.vizhainvites.com";

export function websiteAsset(pathname) {
  return Object.hasOwn(manifest, pathname) ? manifest[pathname] : null;
}

class TransientAssetError extends Error {}

/** Fetch only a checked-in immutable object; never follow an origin redirect. */
export async function readWebsiteAsset(
  pathname,
  { signal, fetchImpl = fetch } = {},
) {
  const asset = websiteAsset(pathname);
  if (!asset) throw Error("Unknown website asset");
  // Both attempts share the deadline; a disconnected caller stops all work.
  const deadline = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
    : AbortSignal.timeout(20000);
  for (let attempt = 0; ; attempt++) {
    deadline.throwIfAborted();
    try {
      const response = await fetchImpl(`${websiteAssetOrigin}/${asset.key}`, {
        redirect: "error",
        cache: "no-store",
        signal: deadline,
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (
          [500, 502, 503, 504].includes(response.status) &&
          !response.headers.has("retry-after")
        )
          throw new TransientAssetError(
            "Website asset temporarily unavailable",
          );
        throw Error("Website asset unavailable");
      }
      if (
        response.headers.get("content-type")?.split(";")[0] !== asset.mimeType
      ) {
        await response.body?.cancel();
        throw Error("Website asset type mismatch");
      }
      if (!response.body) throw Error("Website asset body missing");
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
    } catch (error) {
      if (
        attempt >= 1 ||
        deadline.aborted ||
        !(error instanceof TypeError || error instanceof TransientAssetError)
      )
        throw error;
      // A verified immutable GET can be repeated; integrity failures cannot.
      await delay(150, undefined, { signal: deadline });
    }
  }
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
