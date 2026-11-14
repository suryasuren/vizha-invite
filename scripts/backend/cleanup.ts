import nextEnv from "@next/env";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
const pool = createPool(config);
try {
  await assertDatabaseIdentity(pool, config);
  for (const [table, column, id] of [
    ["auth_verifications", "expiresAt", "id"],
    ["auth_sessions", "expiresAt", "id"],
    ["request_limits", "expires_at", "key"],
  ]) {
    const result = await pool.query(
      `DELETE FROM "${table}" WHERE "${id}" IN (SELECT "${id}" FROM "${table}" WHERE "${column}" < now() ORDER BY "${column}" LIMIT 10000)`,
    );
    console.log(`Removed ${result.rowCount} expired ${table} records.`);
  }
} finally {
  await pool.end();
}
