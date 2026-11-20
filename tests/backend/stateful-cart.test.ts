import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
import assert from "node:assert/strict";
import test from "node:test";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { rehearseStatefulCart } from "../../scripts/backend/stateful-cart-rehearsal";

test(
  "seeded cart transitions preserve isolation, revision and failure invariants",
  { timeout: 120000 },
  async () => {
    const config = backendConfig();
    assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
    assert.equal(new URL(config.databaseURL).hostname, "127.0.0.1");
    assert.equal(
      new URL(config.databaseURL).pathname,
      "/" + testDatabaseName(),
    );
    const pool = createPool(config);
    try {
      const report = await rehearseStatefulCart(pool, config.databaseId);
      assert.equal(report.status, "PASS");
      assert.equal(report.cleanupVerified, true);
      assert.equal(report.transitions, 72);
      assert.deepEqual(Object.values(report.counts), Array(6).fill(12));
    } finally {
      await pool.end();
    }
  },
);
