import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
import test from "node:test";
import assert from "node:assert/strict";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { rehearsePagination } from "../../scripts/backend/pagination-rehearsal";

if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  new URL(process.env.STAGING_DATABASE_URL!).hostname !== "127.0.0.1" ||
  new URL(process.env.STAGING_DATABASE_URL!).pathname !==
    "/" + testDatabaseName()
)
  throw Error("Isolated local database required.");

test("representative pagination rehearsal verifies real queries and leaves no fixtures", async () => {
  const config = backendConfig(),
    pool = createPool(config, true);
  try {
    await assert.rejects(
      rehearsePagination(pool, "10000000-0000-4000-8000-000000000001"),
    );
    const result = await rehearsePagination(pool, config.databaseId);
    assert.equal(result.status, "PASS");
    assert.equal(result.cleanupVerified, true);
    assert.equal(result.fixtureOrders, 1000);
    assert.equal(result.measurements.length, 18);
    assert.equal(result.plans.length, 12);
    assert.deepEqual(
      new Set(result.measurements.map((row) => row.query)),
      new Set(["publicCatalogue", "storefrontCatalogue", "purchaseHistory"]),
    );
  } finally {
    await pool.end();
  }
});
