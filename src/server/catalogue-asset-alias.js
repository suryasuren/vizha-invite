import { createHash } from "node:crypto";

const maximumBytes = 10 * 1024 * 1024;
export function catalogueAliasMetadata(target, projectRef) {
  if (!/^[a-z]{20}$/.test(projectRef || "") || typeof target !== "string")
    return null;
  try {
    const url = new URL(target);
    const match =
      /^\/storage\/v1\/object\/public\/catalogue-assets-public\/[A-Za-z0-9/_-]+\/([a-f0-9]{64})\.(woff2|webp)$/.exec(
        url.pathname,
      );
    if (
      url.origin !== `https://${projectRef}.supabase.co` ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      /[%\\]/.test(target) ||
      !match
    )
      return null;
    return {
      sha256: match[1],
      mimeType: match[2] === "woff2" ? "font/woff2" : "image/webp",
    };
  } catch {
    return null;
  }
}

/** Preserve same-origin legacy URLs without granting a general redirect proxy. */
export async function catalogueAliasResponse(
  target,
  projectRef,
  request,
  fetchImpl = fetch,
) {
  const asset = catalogueAliasMetadata(target, projectRef);
  if (!asset) return new Response(null, { status: 404 });
  const headers = {
    "Content-Type": asset.mimeType,
    "Cache-Control": "public, max-age=300, s-maxage=86400",
    "X-Content-Type-Options": "nosniff",
    ETag: `"${asset.sha256}"`,
  };
  if (request.headers.get("if-none-match") === headers.ETag)
    return new Response(null, { status: 304, headers });
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(20000)]);
  let response;
  try {
    signal.throwIfAborted();
    response = await fetchImpl(target, {
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      signal,
    });
    if (
      !response.ok ||
      !response.body ||
      response.headers.get("content-type")?.split(";")[0] !== asset.mimeType
    )
      throw Error("Catalogue asset unavailable");
    const declared = response.headers.get("content-length");
    if (
      declared !== null &&
      (!/^\d+$/.test(declared) ||
        Number(declared) < 1 ||
        Number(declared) > maximumBytes)
    )
      throw Error("Invalid catalogue asset size");
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      signal.throwIfAborted();
      size += chunk.length;
      if (size > maximumBytes) throw Error("Catalogue asset exceeds limit");
      chunks.push(Buffer.from(chunk));
    }
    const bytes = Buffer.concat(chunks);
    if (
      !size ||
      (declared !== null && size !== Number(declared)) ||
      createHash("sha256").update(bytes).digest("hex") !== asset.sha256
    )
      throw Error("Catalogue asset checksum mismatch");
    return new Response(bytes, {
      headers: { ...headers, "Content-Length": String(size) },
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
  } finally {
    await response?.body?.cancel().catch(() => {});
  }
}
