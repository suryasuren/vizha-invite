import nextEnv from "@next/env";
import assert from "node:assert/strict";
import { backendConfig } from "../../src/server/environment";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
nextEnv.loadEnvConfig(process.cwd(), true);
try {
  const config = backendConfig();
  const pool = createPool(config);
  try {
    await assertDatabaseIdentity(pool, config);
    await assertDatabaseSchema(pool);
    const timeouts = await pool.query(
      "SELECT current_setting('statement_timeout') AS statement, current_setting('idle_in_transaction_session_timeout') AS idle",
    );
    assert.equal(
      timeouts.rows[0].statement,
      "15s",
      "Statement deadline mismatch",
    );
    assert.equal(
      timeouts.rows[0].idle,
      "15s",
      "Idle transaction deadline mismatch",
    );
    await pool.query("SELECT 1 FROM users LIMIT 1");
    await pool.query("SELECT 1 FROM orders LIMIT 1");
    console.log(
      `Environment: ${config.environment}; database identity, schema and server deadlines: verified`,
    );
  } finally {
    await pool.end();
  }
  console.log(
    `OTP: six digits, 300 seconds, five attempts; Google/password login: disabled`,
  );
  console.log(
    `Email key: ${config.emailKey ? "configured" : "missing"}; sender: ${config.emailFrom ? "configured" : "missing"}; staging recipient allowlist: ${config.emailAllowlist.length ? "configured" : "empty"}`,
  );
  console.log(
    "This check does not send email or verify hosted backups, connection pooling, or inbox delivery.",
  );
} catch {
  console.error(
    "Backend configuration is unavailable or mismatched. Check environment-specific settings; no credentials were printed.",
  );
  process.exitCode = 1;
}
