import nextEnv from "@next/env";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { productMetrics } from "../../src/server/commerce/metrics";
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
const mode = process.argv.find((v) => v.startsWith("--mode="))?.slice(7);
if (mode !== "test" && mode !== "live")
  throw Error(
    "Specify --mode=test or --mode=live; sales modes are never combined.",
  );
const page = Number(
  process.argv.find((v) => v.startsWith("--page="))?.slice(7) || 1,
);
const pool = createPool(config);
try {
  await assertDatabaseIdentity(pool, config);
  console.log(
    JSON.stringify(
      {
        environment: config.environment,
        ...(await productMetrics(pool, mode, page)),
      },
      null,
      2,
    ),
  );
} finally {
  await pool.end();
}
