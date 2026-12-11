import test from "node:test";
import assert from "node:assert/strict";
import { deliveryWorkerConfig } from "../../src/server/delivery/worker-config.js";
const backend = {
  environment: "staging",
  origin: "https://staging.example.com",
  emailAllowlist: ["operator@example.com"],
  secret: "auth-secret",
};
const fixture = (prefix = "STAGING") =>
  Object.fromEntries(
    Object.entries({
      ENABLED: "true",
      RESEND_API_KEY: "test-provider-key",
      EMAIL_FROM: "Invites <invite@example.com>",
      TEST_EMAIL: "operator@example.com",
      PAYLOAD_KEY: "a".repeat(64),
      PAYLOAD_KEY_ID: "release-1",
      BLOBS_SITE_ID: "11111111-1111-4111-8111-111111111111",
      BLOBS_TOKEN: "test-storage-token",
    }).map(([key, value]) => [`${prefix}_DELIVERY_${key}`, value]),
  );

test("worker configuration keeps staging test-only and separates production settings", () => {
  const staging = deliveryWorkerConfig(backend, {
    ...fixture(),
    EMAIL_DELIVERY_MODE: "live",
  });
  assert.equal(staging.sender.EMAIL_DELIVERY_MODE, "test");
  assert.equal(staging.sender.RESEND_TEST_EMAIL, backend.emailAllowlist[0]);
  // Durable storage follows the host: Netlify Blobs on Netlify, PostgreSQL elsewhere.
  assert.equal(staging.payloads.storage, "postgres");
  assert.equal(
    deliveryWorkerConfig(backend, { ...fixture(), NETLIFY: "true" }).payloads
      .storage,
    "netlify",
  );
  assert.equal(staging.siteURL, backend.origin);
  const production = deliveryWorkerConfig(
    {
      ...backend,
      environment: "production",
      origin: "https://www.example.com",
    },
    fixture("PRODUCTION"),
  );
  assert.equal(production.sender.EMAIL_DELIVERY_MODE, "live");
  assert.equal(production.payloads.environment, "production");
});

test("worker refuses missing, shared, public and malformed credentials before work", () => {
  for (const field of [
    "ENABLED",
    "RESEND_API_KEY",
    "PAYLOAD_KEY",
    "PAYLOAD_KEY_ID",
    "BLOBS_SITE_ID",
    "BLOBS_TOKEN",
    "TEST_EMAIL",
  ]) {
    const env = fixture();
    delete env[`STAGING_DELIVERY_${field}`];
    assert.throws(() => deliveryWorkerConfig(backend, env), field);
  }
  for (const other of [
    { STAGING_DELIVERY_TEST_EMAIL: "customer@example.com" },
    { PAYMENT_DATA_KEY: "A".repeat(64) },
    { PRODUCTION_DELIVERY_PAYLOAD_KEY: "a".repeat(64) },
    { PRODUCTION_DELIVERY_RESEND_API_KEY: "test-provider-key" },
    {
      PRODUCTION_DELIVERY_BLOBS_SITE_ID:
        fixture().STAGING_DELIVERY_BLOBS_SITE_ID,
    },
    { PRODUCTION_DELIVERY_BLOBS_TOKEN: "test-storage-token" },
    { NEXT_PUBLIC_DELIVERY_PAYLOAD_KEY: "secret" },
    { STAGING_DELIVERY_PREVIOUS_PAYLOAD_KEYS: "not-json" },
    { STAGING_DELIVERY_PREVIOUS_PAYLOAD_KEYS: "[]" },
    { STAGING_DELIVERY_PREVIOUS_PAYLOAD_KEYS: '{"old":"bad"}' },
    {
      STAGING_DELIVERY_PREVIOUS_PAYLOAD_KEYS: JSON.stringify({
        old: "A".repeat(64),
      }),
    },
    { STAGING_DELIVERY_BLOBS_SITE_ID: "-".repeat(36) },
  ])
    assert.throws(() =>
      deliveryWorkerConfig(backend, { ...fixture(), ...other }),
    );
  assert.throws(() =>
    deliveryWorkerConfig({ ...backend, secret: "a".repeat(64) }, fixture()),
  );
  assert.throws(() =>
    deliveryWorkerConfig(
      { ...backend, origin: "http://localhost:5173" },
      fixture(),
    ),
  );
  assert.throws(() =>
    deliveryWorkerConfig({ ...backend, environment: "preview" }, fixture()),
  );
});

test("retained delivery keys are bounded, distinct and compatible with configuration", () => {
  const previousKeys = { old: "b".repeat(64) };
  const configured = deliveryWorkerConfig(backend, {
    ...fixture(),
    STAGING_DELIVERY_PREVIOUS_PAYLOAD_KEYS: JSON.stringify(previousKeys),
  });
  assert.deepEqual(configured.payloads.previousKeys, previousKeys);
  assert.throws(() =>
    deliveryWorkerConfig(backend, {
      ...fixture(),
      STAGING_DELIVERY_PREVIOUS_PAYLOAD_KEYS: JSON.stringify(
        Object.fromEntries(
          [1, 2, 3, 4].map((n) => ["old" + n, String(n).repeat(64)]),
        ),
      ),
    }),
  );
});
