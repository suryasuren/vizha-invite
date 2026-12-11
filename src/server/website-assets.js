import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import manifest from "./website-assets.json" with { type: "json" };

export const websiteAssetOrigin = "https://assets.vizhainvites.com";

export function websiteAsset(pathname) {
  return Object.hasOwn(manifest, pathname) ? manifest[pathname] : null;
}

class TransientAssetError extends Error {}

export async function readWebsiteAsset(
  pathname,
  { signal, fetchImpl = fetch } = {},
) {
  const asset = websiteAsset(pathname);
  if (!asset) throw Error("Unknown website asset");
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
      await delay(150, undefined, { signal: deadline });
    }
  }
}

const memoryLimit = 32 * 1024 * 1024;
const memoryItemLimit = 2 * 1024 * 1024;
const memory = new Map();
const reading = new Map();
let memoryBytes = 0;

function rememberAsset(pathname, body) {
  if (body.length > memoryItemLimit || memory.has(pathname)) return;
  memory.set(pathname, body);
  memoryBytes += body.length;
  for (const [key, value] of memory) {
    if (memoryBytes <= memoryLimit) break;
    memory.delete(key);
    memoryBytes -= value.length;
  }
}

async function cachedWebsiteAsset(pathname, signal) {
  const remembered = memory.get(pathname);
  if (remembered) {
    memory.delete(pathname);
    memory.set(pathname, remembered);
    return remembered;
  }
  let pending = reading.get(pathname);
  if (!pending) {
    pending = readWebsiteAsset(pathname).finally(() =>
      reading.delete(pathname),
    );
    reading.set(pathname, pending);
  }
  const body = await Promise.race([
    pending,
    new Promise((_, reject) => {
      signal?.throwIfAborted();
      signal?.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
    }),
  ]);
  rememberAsset(pathname, body);
  return body;
}

const contentAddressed = (pathname, asset) =>
  /^\/assets\/catalogue\/[a-f0-9]{64}\.[a-z0-9]+$/.test(pathname) &&
  pathname.slice(18, 82) === asset.sha256;

export async function websiteAssetResponse(pathname, request) {
  const asset = websiteAsset(pathname);
  if (!asset) return null;
  const headers = {
    "Content-Type": asset.mimeType,
    "Cache-Control": contentAddressed(pathname, asset)
      ? "public, max-age=31536000, immutable"
      : "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800",
    ETag: `"${asset.sha256}"`,
    "X-Content-Type-Options": "nosniff",
    "X-Asset-Storage": "r2",
  };
  if (request.headers.get("if-none-match") === headers.ETag)
    return new Response(null, { status: 304, headers });
  try {
    const body = await cachedWebsiteAsset(pathname, request.signal);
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
