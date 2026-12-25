// These are the only pages that belong in search results and the sitemap.
export const publicRoutes = [
  "/",
  "/e-invitations/",
  "/video-invitations/",
  "/help/",
  "/about/",
  "/privacy/",
  "/shipping/",
  "/refunds/",
  "/terms/",
];

export const privatePrefixes = [
  "/admin/",
  "/api/",
  "/downloads/",
  "/account/",
  "/login/",
  "/cart/",
  "/studio/",
];

const stagingHost = "staging.vizhainvites.com";

// Only the named storefront can opt out of the default staging noindex.
// Preview deployments and forwarded domains must stay blocked.
export function stagingSearchHosts(env = process.env) {
  if (env.APP_ENV !== "staging") return [];
  const hosts = env.NODE_ENV === "production" ? [stagingHost] : [];
  const local = localSearchHost(env);
  if (local) hosts.push(local);
  return hosts;
}

export function localSearchHost(env = process.env) {
  const quality =
    env.VIZHA_BACKEND_TEST === "true" && env.VIZHA_QUALITY_TEST === "true";
  if (env.APP_ENV !== "staging" || (env.NODE_ENV !== "development" && !quality))
    return null;
  const origin = new URL(env.STAGING_APP_ORIGIN || "http://127.0.0.1:5173");
  return ["127.0.0.1", "localhost"].includes(origin.hostname)
    ? origin.host
    : null;
}

export function searchOrigin(env = process.env) {
  const production = env.APP_ENV === "production";
  const configured = env.SITE_URL || (production && env.PRODUCTION_APP_ORIGIN);
  const fallback = "https://vizhainvites.com";
  const url = new URL(configured || fallback);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (!production && local) return fallback;
  if (
    local ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    (production &&
      env.PRODUCTION_APP_ORIGIN &&
      url.origin !== env.PRODUCTION_APP_ORIGIN)
  )
    throw new Error("Set SITE_URL to the HTTPS site origin before building.");
  // SITE_URL also controls delivery links. Keep those on staging while
  // canonical URLs, structured data and sitemap entries prefer production.
  if (!production && url.hostname === stagingHost) return fallback;
  return url.origin;
}
