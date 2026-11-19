import nextEnv from "@next/env";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { authenticationLifetimeStatus } from "../../src/server/maintenance/authentication";

if (process.argv.length !== 2) throw Error("This check takes no arguments.");
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
const pool = createPool(config);
try {
  await assertDatabaseIdentity(pool, config);
  await assertDatabaseSchema(pool);
  const result = await authenticationLifetimeStatus(pool);
  console.log(
    JSON.stringify({ environment: config.environment, ...result }, null, 2),
  );
  if (result.status !== "PASS") process.exitCode = 1;
} catch {
  console.error(
    JSON.stringify({
      status: "UNAVAILABLE",
      message:
        "Authentication lifetime inspection failed. Check database identity, schema and connectivity.",
    }),
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
