import assert from "node:assert/strict";
import test from "node:test";
import {
  localSearchHost,
  privatePrefixes,
  publicRoutes,
  searchOrigin,
  stagingSearchHosts,
} from "../../src/lib/search-policy.js";

test("local search is limited to loopback development and isolated quality tests", () => {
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

test("only the official staging host and isolated test origin opt in", () => {
  const staging = {
    APP_ENV: "staging",
    NODE_ENV: "production",
    SITE_URL: "https://staging.vizhainvites.com",
  };
  assert.deepEqual(stagingSearchHosts(staging), ["staging.vizhainvites.com"]);
  assert.equal(searchOrigin(staging), "https://vizhainvites.com");
  assert.deepEqual(
    stagingSearchHosts({ ...staging, APP_ENV: "production" }),
    [],
  );
  assert.deepEqual(stagingSearchHosts({}), []);
  const quality = {
    ...staging,
    VIZHA_BACKEND_TEST: "true",
    VIZHA_QUALITY_TEST: "true",
    STAGING_APP_ORIGIN: "https://127.0.0.1:6123",
  };
  assert.deepEqual(stagingSearchHosts(quality), [
    "staging.vizhainvites.com",
    "127.0.0.1:6123",
  ]);
  assert.equal(
    localSearchHost({
      ...quality,
      STAGING_APP_ORIGIN: "https://preview.example",
    }),
    null,
  );
  assert.equal(
    localSearchHost({ ...quality, VIZHA_BACKEND_TEST: "false" }),
    null,
  );
});
