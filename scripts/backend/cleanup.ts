import nextEnv from "@next/env";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { cleanupExpiredRecords } from "../../src/server/maintenance/cleanup";
import { reportFailure } from "../../src/server/observability";
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
const pool = createPool(config);
try {
  await assertDatabaseIdentity(pool, config);
  console.log(
    JSON.stringify({
      environment: config.environment,
      removed: await cleanupExpiredRecords(pool),
    }),
  );
} catch (error) {
  reportFailure(error);
  console.error(
    "Expired-record cleanup failed; retry the bounded cleanup after checking database health.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
