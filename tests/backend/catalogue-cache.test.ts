import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { GET } from "../../src/app/api/catalogue/route";
import { backend } from "../../src/server/runtime";

if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  new URL(process.env.STAGING_DATABASE_URL!).hostname !== "127.0.0.1" ||
  new URL(process.env.STAGING_DATABASE_URL!).pathname !==
    "/" + testDatabaseName()
)
  throw Error("Isolated local database required.");

after(async () => {
  await backend().pool.end();
});

test("Netlify cache variation preserves catalogue pages and malformed-query rejection", async () => {
  const adapter = await import(
    new URL(
      "../../node_modules/@netlify/plugin-nextjs/dist/run/headers.js",
      import.meta.url,
    ).href
  );
  const cache = new Map<string, Response>();
  let variation = "",
    hits = 0;
  const request = async (query: string) => {
    const url = new URL(`https://staging.example.test/api/catalogue/${query}`);
    const directives = variation.split(",").map((s) => s.trim());
    const selected = new URLSearchParams();
    for (const [key, value] of url.searchParams)
      if (
        directives.includes("query") ||
        directives.some(
          (directive) =>
            directive.startsWith("query=") &&
            directive.slice(6).split("|").includes(key),
        )
      )
        selected.append(key, value);
    selected.sort();
    const key = url.pathname + "?" + selected.toString();
    const stored = cache.get(key);
    if (stored) {
      hits++;
      return stored.clone();
    }
    const incoming = new Request(url);
    const response = await GET(incoming);
    adapter.setVaryHeaders(response.headers, incoming, { basePath: "" });
    variation = response.headers.get("netlify-vary")!;
    if (/^public,/.test(response.headers.get("cache-control") || "")) {
      // Store under the policy emitted by the response, including adapter merging.
      assert(variation.split(",").includes("query"));
      const full = new URLSearchParams(url.searchParams);
      full.sort();
      cache.set(url.pathname + "?" + full.toString(), response.clone());
    }
    return response;
  };
  for (let i = 0; i < 3; i++) {
    const response = await request("?page=1");
    assert.equal(response.status, 200);
    assert.equal((await response.json()).page, 1);
  }
  assert.equal(hits, 2, "Valid catalogue caching must remain available");
  const second = await request("?page=2");
  assert.equal(second.status, 200);
  assert.equal((await second.json()).page, 2);
  for (const query of [
    "?page=0",
    "?page=1&page=1",
    "?page=1&page=2",
    "?category=UPPER",
  ]) {
    const response = await request(query);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "INVALID_QUERY");
    assert.match(response.headers.get("cache-control")!, /no-store/);
    assert(response.headers.get("netlify-vary")!.split(",").includes("query"));
  }
});
