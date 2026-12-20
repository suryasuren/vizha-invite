// These are the only pages that belong in search results and the sitemap.
export const publicRoutes = [
  "/",
  "/e-invitations/",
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

// Local development uses the staging backend. Never opt a staging build,
// forwarded domain or arbitrary request host into the local search preview.
export function localSearchHost(env = process.env) {
  if (env.NODE_ENV !== "development" || env.APP_ENV !== "staging") return null;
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
  return url.origin;
}
