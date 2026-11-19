import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import {
  cleanupQualityFixtures,
  qualityFixtureEmail,
} from "../../scripts/backend/quality-fixtures";

test("quality cleanup removes only its run and refuses hosted or malformed targets", async () => {
  const config = backendConfig();
  assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
  assert.equal(new URL(config.databaseURL).pathname, "/" + testDatabaseName());
  const pool = createPool(config),
    runId = randomUUID(),
    otherRun = randomUUID();
  const owners = [randomUUID(), randomUUID()];
  const emails = [qualityFixtureEmail(runId), qualityFixtureEmail(otherRun)];
  try {
    for (let i = 0; i < owners.length; i++)
      await pool.query(
        'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
        [owners[i], "Cleanup fixture", emails[i]],
      );
    assert.throws(() => qualityFixtureEmail("%"));
    await assert.rejects(
      cleanupQualityFixtures(pool, { ...config, local: false }, runId),
    );
    await assert.rejects(
      cleanupQualityFixtures(
        pool,
        {
          ...config,
          databaseURL: config.databaseURL.replace(
            testDatabaseName(),
            "vizha_staging",
          ),
        },
        runId,
      ),
    );
    await assert.rejects(cleanupQualityFixtures(pool, config, "%"));
    assert.equal(
      (await cleanupQualityFixtures(pool, config, runId)).removedUsers,
      1,
    );
    assert.equal(
      (await cleanupQualityFixtures(pool, config, runId)).removedUsers,
      0,
    );
    const remaining = await pool.query(
      "SELECT id FROM users WHERE id=ANY($1::text[])",
      [owners],
    );
    assert.deepEqual(remaining.rows, [{ id: owners[1] }]);
  } finally {
    await pool.query("DELETE FROM users WHERE id=ANY($1::text[])", [owners]);
    await pool.end();
  }
});
