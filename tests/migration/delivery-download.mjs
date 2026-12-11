import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { generatedTestDatabase } from "../../scripts/testing/isolated-test-database.ts";
import { backendConfig } from "../../src/server/environment.ts";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool.ts";
import { authenticateTestContext } from "../helpers/test-auth.ts";

const config = backendConfig(),
  origin = process.env.AUDIT_URL;
assert(
  config.local && config.environment === "staging" && origin === config.origin,
);
assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
assert(generatedTestDatabase(config.databaseURL, config.databaseId));
assert.notEqual(process.env.STAGING_DELIVERY_ARCHIVE_ENABLED, "true");
const pool = createPool(config);
const browser = await chromium.launch({ channel: "chrome" });
const checks = [];
let status = "FAIL";
const headers = { Accept: "text/html,application/xhtml+xml" };
const privateResponse = (response) => {
  assert.match(
    response.headers()["cache-control"],
    /private.*no-store|no-store.*private/,
  );
  assert.equal(response.headers()["referrer-policy"], "no-referrer");
  assert.equal(response.headers()["x-content-type-options"], "nosniff");
  assert.match(response.headers()["x-request-id"], /^[a-f0-9-]{36}$/);
};
try {
  await assertDatabaseIdentity(pool, config);
  const guest = await browser.newContext();
  const owner = await browser.newContext();
  const stranger = await browser.newContext();
  const id = randomUUID(),
    path = `/downloads/invitations/${id}/`;
  const redirect = await guest.request.get(origin + path, {
    headers,
    maxRedirects: 0,
  });
  assert.equal(redirect.status(), 303);
  privateResponse(redirect);
  const login = new URL(redirect.headers().location);
  assert.equal(login.origin, origin);
  assert.equal(login.pathname, "/login/");
  assert.equal(login.searchParams.get("next"), path);
  assert.equal(
    (
      await guest.request.get(origin + path + "?key=hostile", {
        maxRedirects: 0,
      })
    ).status(),
    404,
  );
  assert.equal(
    (
      await guest.request.get(origin + "/downloads/invitations/invalid/", {
        maxRedirects: 0,
      })
    ).status(),
    404,
  );
  checks.push(
    "Guests return to the existing login with a canonical same-origin destination; malformed paths and queries fail closed",
  );
  const { email } = await authenticateTestContext(owner, origin);
  await authenticateTestContext(stranger, origin);
  const user = (
    await pool.query("SELECT id FROM users WHERE email=$1", [email])
  ).rows[0];
  const orderId = randomUUID();
  await pool.query(
    `INSERT INTO orders(id,user_id,provider_order_id,receipt,mode,currency,subtotal,discount,tax,amount,status,billing_snapshot)
    VALUES($1,$2,$3,$3,'live','INR',100,0,0,100,'paid','{}')`,
    [orderId, user.id, `fixture_${orderId}`],
  );
  await pool.query(
    `INSERT INTO order_items(id,order_id,source_item_id,product_id,product_name,snapshot)
    VALUES($1,$2,$3,1,'Download fixture','{}')`,
    [id, orderId, id],
  );
  const foreign = await stranger.request.get(origin + path, {
    headers,
    maxRedirects: 0,
  });
  assert.equal(foreign.status(), 404);
  privateResponse(foreign);
  const disabled = await owner.request.get(origin + path, {
    headers,
    maxRedirects: 0,
  });
  assert.equal(disabled.status(), 503);
  assert.equal(disabled.headers().location, undefined);
  privateResponse(disabled);
  checks.push(
    "Foreign accounts cannot access the item; a paid owner receives a private unavailable response while storage is disabled, never a placeholder or public link",
  );
  const signedInReturn = await owner.request.get(login.href, {
    maxRedirects: 0,
  });
  assert.equal(signedInReturn.status(), 307);
  assert.equal(
    new URL(signedInReturn.headers().location, origin).pathname,
    path,
  );
  await pool.query("UPDATE orders SET status='refunded' WHERE id=$1", [
    orderId,
  ]);
  const refunded = await owner.request.get(origin + path, {
    headers,
    maxRedirects: 0,
  });
  assert.equal(refunded.status(), 404);
  checks.push(
    "Signed-in login returns to the canonical download; a refunded purchase immediately loses authorization for new links",
  );
  let limited;
  for (let n = 0; n < 30; n++)
    limited = await owner.request.get(origin + path, {
      headers,
      maxRedirects: 0,
    });
  assert.equal(limited.status(), 429);
  assert(Number(limited.headers()["retry-after"]) > 0);
  privateResponse(limited);
  checks.push(
    "Repeated link requests are rate limited with Retry-After and no cacheable redirect",
  );
  status = "PASS";
} finally {
  await browser.close();
  await pool.end();
  await mkdir("performance-results", { recursive: true });
  await writeFile(
    "performance-results/delivery-download.json",
    JSON.stringify(
      {
        status,
        checks,
        scope:
          "Actual local production Next routes and generated account/purchase fixtures. Private R2 publication, signed-link expiry and real email delivery are separate acceptance; no external storage or provider send is performed.",
      },
      null,
      2,
    ) + "\n",
  );
}
