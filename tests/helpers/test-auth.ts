import assert from "node:assert/strict";
import { generatedTestDatabase } from "../../scripts/testing/isolated-test-database";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { BrowserContext } from "playwright";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { createAuthentication } from "../../src/server/auth/factory";
import { handleAuth } from "../../src/server/auth/handler";

export async function authenticateTestContext(
  context: BrowserContext,
  origin: string,
  paymentAdmin = false,
) {
  const base = backendConfig();
  const database = new URL(base.databaseURL);
  assert(process.env.VIZHA_BACKEND_TEST === "true" && base.local);
  assert.equal(database.hostname, "127.0.0.1");
  assert(generatedTestDatabase(base.databaseURL, base.databaseId));
  assert.equal(origin, base.origin);
  const pool = createPool(base);
  const runId = process.env.VIZHA_QUALITY_RUN_ID || "";
  assert.match(
    runId,
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
  );
  const email = paymentAdmin
    ? process.env.STAGING_ADMIN_EMAILS!
    : `quality-${runId}-${randomUUID()}@example.invalid`;
  if (paymentAdmin)
    assert.match(email, /^payments-[a-f0-9-]{36}@example[.]invalid$/);
  const config = {
    ...base,
    emailAllowlist: [email],
    emailKey: "captured",
    emailFrom: "Test <test@example.com>",
  };
  let otp = "";
  const auth = createAuthentication(config, pool, async (value) => {
    otp = value.otp;
  });
  try {
    await assertDatabaseIdentity(pool, config);
    await pool.query("DELETE FROM request_limits");
    const sent = await handleAuth(
      new Request(`${origin}/api/auth/email-otp/send-verification-otp/`, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      }),
      async () => ({ config, pool, auth }),
    );
    assert.equal(sent.status, 200);
    assert.match(otp, /^\d{6}$/);
    const signed = await context.request.post(
      `${origin}/api/auth/sign-in/email-otp/`,
      {
        ignoreHTTPSErrors: process.env.QUALITY_HTTP2 === "true",
        headers: { Origin: origin },
        data: { email, otp },
      },
    );
    assert.equal(signed.status(), 200);
    const profile = await context.request.post(`${origin}/api/profile/`, {
      ignoreHTTPSErrors: process.env.QUALITY_HTTP2 === "true",
      headers: { Origin: origin },
      data: {
        name: "Quality Customer",
        mobile: "9876543210",
        whatsappMobile: "9876543210",
        state: "Tamil Nadu",
      },
    });
    assert.equal(profile.status(), 200);
    return { email };
  } finally {
    await pool.end();
  }
}

export async function seedTestCart(context: BrowserContext, origin: string) {
  const config = backendConfig();
  assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
  assert(generatedTestDatabase(config.databaseURL, config.databaseId));
  assert.equal(origin, config.origin);
  const item = {
    version: 1,
    id: randomUUID(),
    design: 1,
    language: "ta",
    origin: "studio",
    updatedAt: Date.now(),
    document: JSON.parse(
      await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
    ),
  };
  const response = await context.request.put(
    `${origin}/api/cart/items/${item.id}/`,
    {
      ignoreHTTPSErrors: process.env.QUALITY_HTTP2 === "true",
      headers: { Origin: origin },
      data: { item, expectedUpdatedAt: null },
    },
  );
  assert.equal(response.status(), 200);
  return (await response.json()).items.find(
    (value: { id: string }) => value.id === item.id,
  );
}
