import assert from "node:assert/strict";
import test from "node:test";
import { probeHostedEdge } from "../../scripts/backend/hosted-edge-probes.mjs";

const origin = "https://staging.example.test";
const bodies = {
  "/api/health/": { status: "ready" },
  "/api/session/": { user: null },
  "/api/payments/config/": {
    enabled: true,
    mode: "test",
    pendingOrderId: null,
  },
  "/api/catalogue/": {
    page: 1,
    hasMore: false,
    products: [],
    productTypes: [],
    categories: [],
  },
  "/api/storefront/catalogue/": {
    page: 1,
    hasMore: false,
    products: [],
    featuredIds: [],
    homeFeaturedIds: [],
  },
};
function fixture(url, options) {
  const method = options.method || "GET";
  assert.equal(url.origin, origin);
  assert(["GET", "HEAD", "OPTIONS"].includes(method));
  assert.equal(options.redirect, "error");
  assert(options.signal instanceof AbortSignal);
  const body = bodies[url.pathname] || {
    error: "Sign in required",
    code: "UNAUTHENTICATED",
  };
  return new Response(method === "GET" ? JSON.stringify(body) : null, {
    status: method === "OPTIONS" ? 204 : bodies[url.pathname] ? 200 : 401,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Request-ID": "10000000-0000-4000-8000-000000000001",
      "X-Content-Type-Options": "nosniff",
      "Strict-Transport-Security": "max-age=31536000",
      Allow: "GET, HEAD, OPTIONS",
    },
  });
}

test("hosted probes cover read-only methods and guest contracts", async () => {
  const result = await probeHostedEdge(origin, fixture);
  assert.equal(result.status, "PASS", JSON.stringify(result.checks));
  assert.equal(result.checks.length, 21);
});

test("hosting login HTML cannot pass as an application guest rejection", async () => {
  const result = await probeHostedEdge(
    origin,
    () =>
      new Response("<html>private-login-detail</html>", {
        status: 401,
        headers: { "Content-Type": "text/html" },
      }),
  );
  assert.equal(result.status, "FAIL");
  const cart = result.checks.find((row) => row.path === "/api/cart/");
  assert(cart.failures.some((message) => message.includes("Expected JSON")));
  assert(!JSON.stringify(result).includes("private-login-detail"));
});

test("a cacheable private response fails despite a valid JSON contract", async () => {
  const result = await probeHostedEdge(origin, (url, options) => {
    const response = fixture(url, options);
    if (url.pathname === "/api/session/")
      response.headers.set("Cache-Control", "public, max-age=3600");
    return response;
  });
  assert.equal(result.status, "FAIL");
  assert(
    result.checks
      .find((row) => row.path === "/api/session/")
      .failures.includes("Private no-store cache policy missing"),
  );
});

test("invalid hosted origins fail before a request can be sent", async () => {
  for (const target of [
    "http://staging.example.test",
    `${origin}/unexpected/`,
    `${origin}/?token=private`,
    "https://user:secret@staging.example.test",
  ])
    await assert.rejects(
      probeHostedEdge(target, () => assert.fail("Unexpected request")),
    );
});
