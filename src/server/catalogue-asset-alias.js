import { createHash } from "node:crypto";
import { reportFailure } from "./observability.js";

const maximumBytes = 10 * 1024 * 1024;

// Aliases are immutable (publication inserts with ON CONFLICT DO NOTHING and
// the runtime role cannot write them), so the small table is held in memory:
// unknown /assets/ paths are answered without a database query. A newly
// published alias becomes visible within one refresh interval.
const aliasRefreshMs = 5 * 60 * 1000;
const aliasRetryMs = 30 * 1000;
const aliasLimit = 10000;
const aliasTables = new WeakMap();

/**
 * @param {{query: (sql: string, values: unknown[]) => Promise<{rows: {path: string, target_url: string}[]}>}} pool
 * @param {string} path
 * @param {() => Promise<void>} [verify] database identity check, run before every read
 * @param {() => number} [now]
 * @returns {Promise<string | null>}
 */
export async function catalogueAliasTarget(
  pool,
  path,
  verify = async () => {},
  now = Date.now,
) {
  let table = aliasTables.get(pool);
  if (!table) aliasTables.set(pool, (table = { due: 0 }));
  const current = table;
  if (now() >= current.due) {
    current.pending ??= verify()
      .then(() =>
        pool.query(
          "SELECT path,target_url FROM catalogue_asset_aliases ORDER BY path LIMIT $1",
          [aliasLimit + 1],
        ),
      )
      .then(({ rows }) => {
        if (rows.length > aliasLimit)
          throw Error("Catalogue asset aliases exceed the in-memory limit.");
        current.paths = new Map(rows.map((row) => [row.path, row.target_url]));
        current.due = now() + aliasRefreshMs;
      })
      .catch((error) => {
        current.due = now() + aliasRetryMs;
        throw error;
      })
      .finally(() => {
        current.pending = undefined;
      });
    if (current.paths) current.pending.catch(reportFailure);
    else await current.pending;
  }
  return current.paths?.get(path) ?? null;
}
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
