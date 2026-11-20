import assert from "node:assert/strict";
import test from "node:test";
import { probeHostedCatalogue } from "../../scripts/backend/hosted-catalogue-probes.mjs";

const origin = "https://staging.example.test";
function fixture(url, options) {
  assert.equal(url.origin, origin);
  assert.equal(options.method, "GET");
  assert.equal(options.redirect, "error");
  assert(options.signal instanceof AbortSignal);
  const query = url.searchParams;
  const page = query.get("page") || "1";
  const invalid =
    query.getAll("page").length > 1 ||
    !/^[1-9]\d*$/.test(page) ||
    Number(page) > 10000 ||
    query.has("category");
  const body = invalid
    ? { error: "Invalid query", code: "INVALID_QUERY" }
    : {
        page: Number(page),
        hasMore: false,
        products: [],
        ...(url.pathname === "/api/catalogue/"
          ? { productTypes: [], categories: [] }
          : { featuredIds: [], homeFeaturedIds: [] }),
      };
  return new Response(JSON.stringify(body), {
    status: invalid ? 400 : 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Request-ID": "10000000-0000-4000-8000-000000000001",
    },
  });
}

test("hosted catalogue checks preserve bounds and query rejection without mutations", async () => {
  const result = await probeHostedCatalogue(origin, fixture);
  assert.equal(result.status, "PASS", JSON.stringify(result.checks));
  assert.equal(result.checks.length, 22);
});

test("hosted catalogue checks reject login HTML and omit its private contents", async () => {
  const result = await probeHostedCatalogue(
    origin,
    () => new Response("private-login-token", { status: 401 }),
  );
  assert.equal(result.status, "FAIL");
  assert(result.checks.every((check) => check.status === "FAIL"));
  assert(!JSON.stringify(result).includes("private-login-token"));
});

test("hosted catalogue checks reject dropped query strings and changed repeated reads", async () => {
  const dropped = await probeHostedCatalogue(origin, (url, options) =>
    fixture(new URL(url.pathname, origin), options),
  );
  assert.equal(dropped.status, "FAIL");
  let requests = 0;
  const changed = await probeHostedCatalogue(origin, async (url, options) => {
    const response = fixture(url, options);
    if (++requests === 2) {
      const body = await response.json();
      body.hasMore = true;
      return Response.json(body, { headers: response.headers });
    }
    return response;
  });
  assert.equal(changed.status, "FAIL");
  assert.equal(changed.checks[1].status, "FAIL");
});
