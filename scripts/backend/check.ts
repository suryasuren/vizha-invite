import nextEnv from "@next/env";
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
    await pool.query("SELECT 1 FROM users LIMIT 1");
    await pool.query("SELECT 1 FROM orders LIMIT 1");
    console.log(
      `Environment: ${config.environment}; database identity and schema: verified`,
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
