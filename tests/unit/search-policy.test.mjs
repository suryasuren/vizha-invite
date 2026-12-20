import assert from "node:assert/strict";
import test from "node:test";
import {
  localSearchHost,
  privatePrefixes,
  publicRoutes,
  searchOrigin,
} from "../../src/lib/search-policy.js";

test("the search preview is limited to loopback development", () => {
  const env = { NODE_ENV: "development", APP_ENV: "staging" };
  assert.equal(localSearchHost(env), "127.0.0.1:5173");
  assert.equal(
    localSearchHost({ ...env, STAGING_APP_ORIGIN: "http://localhost:5173" }),
    "localhost:5173",
  );
  assert.equal(
    localSearchHost({
      ...env,
      STAGING_APP_ORIGIN: "https://staging.vizhainvites.com",
    }),
    null,
  );
  assert.equal(localSearchHost({ ...env, NODE_ENV: "production" }), null);
  assert.equal(localSearchHost({ ...env, APP_ENV: "production" }), null);
  assert.equal(localSearchHost({}), null);
});

test("public metadata never falls back to localhost or an empty sitemap", () => {
  assert.equal(searchOrigin({}), "https://vizhainvites.com");
  assert.equal(
    searchOrigin({ SITE_URL: "http://127.0.0.1:5173" }),
    "https://vizhainvites.com",
  );
  const production = {
    APP_ENV: "production",
    PRODUCTION_APP_ORIGIN: "https://vizhainvites.com",
  };
  assert.equal(searchOrigin(production), production.PRODUCTION_APP_ORIGIN);
  for (const SITE_URL of [
    "http://localhost:5173",
    "https://staging.vizhainvites.com",
    "https://vizhainvites.com/cart/",
    "https://user@vizhainvites.com",
  ]) {
    assert.throws(() => searchOrigin({ ...production, SITE_URL }));
  }
  assert.equal(new Set(publicRoutes).size, 8);
  for (const path of publicRoutes)
    assert(!privatePrefixes.some((prefix) => path.startsWith(prefix)));
});
