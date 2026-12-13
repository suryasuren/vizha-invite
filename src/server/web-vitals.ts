// Anonymous page-speed readings sent by visitors' browsers
// (src/lib/performance.js). They are written to the server log only: no
// database, no account, no address and no query string is kept.
import type { z } from "zod";
import type { requestSchemas } from "./api/contracts.js";

type Reading = z.infer<typeof requestSchemas.webVitals>;

const knownRoutes = new Set([
  "/",
  "/about/",
  "/account/",
  "/cart/",
  "/e-invitations/",
  "/help/",
  "/login/",
  "/privacy/",
  "/refunds/",
  "/shipping/",
  "/studio/",
  "/terms/",
]);

/** Reduces a browser path to a known page so a log never carries an ID. */
export function readingRoute(path: string) {
  const bare = path.split(/[?#]/, 1)[0];
  const route = bare.endsWith("/") ? bare : `${bare}/`;
  if (knownRoutes.has(route)) return route;
  if (route === "/admin/" || route.startsWith("/admin/")) return "/admin/";
  return "other";
}

/**
 * In-memory fixed-window limit per client address, plus a total per window,
 * so a flood of readings cannot fill the logs. Kept in memory because a
 * reading is not worth a database round trip; each server instance counts on
 * its own. Addresses are held only for the window and never logged.
 */
export function readingLimiter({
  windowMs = 60_000,
  perClient = 30,
  total = 600,
  maxClients = 10_000,
  now = Date.now,
} = {}) {
  let windowStart = 0;
  let admitted = 0;
  const clients = new Map<string, number>();
  return function admit(client: string) {
    const at = now();
    if (at - windowStart >= windowMs) {
      windowStart = at;
      admitted = 0;
      clients.clear();
    }
    const count = clients.get(client) ?? 0;
    if (count >= perClient || admitted >= total) return false;
    if (count === 0 && clients.size >= maxClients) return false;
    clients.set(client, count + 1);
    admitted++;
    return true;
  };
}

export function readingEvent(reading: Reading) {
  return {
    event: "web_vitals",
    route: readingRoute(reading.route),
    viewport: reading.viewport,
    network: reading.network,
    metrics: reading.metrics.map((metric) => ({
      name: metric.name,
      // CLS is a unitless score; the others are milliseconds.
      value:
        metric.name === "CLS"
          ? Math.round(metric.value * 10000) / 10000
          : Math.round(metric.value),
      rating: metric.rating,
      // Random per page view; lets repeated sends of one view be counted once.
      id: metric.id,
      navigationType: metric.navigationType,
    })),
    longTasks: {
      count: reading.longTasks.count,
      total: Math.round(reading.longTasks.total),
      max: Math.round(reading.longTasks.max),
    },
  };
}

export function logReading(reading: Reading) {
  try {
    console.log(
      JSON.stringify({
        ...readingEvent(reading),
        timestamp: new Date().toISOString(),
      }),
    );
  } catch {}
}
