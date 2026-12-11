import nextEnv from "@next/env";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import {
  deliveryQueueStatus,
  recoverExpiredDeliveries,
} from "../../src/server/delivery/jobs";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== "--recover-expired"))
  throw Error("Usage: npm run backend:delivery:status -- [--recover-expired]");
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
const pool = createPool(config);
try {
  await assertDatabaseIdentity(pool, config);
  if (args[0] === "--recover-expired")
    console.log(
      JSON.stringify({ recovered: await recoverExpiredDeliveries(pool) }),
    );
  console.log(
    JSON.stringify(
      {
        environment: config.environment,
        queue: await deliveryQueueStatus(pool),
      },
      null,
      2,
    ),
  );
} catch {
  console.error(
    "Delivery queue check failed. Verify database identity and migrations; no customer data was printed.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
