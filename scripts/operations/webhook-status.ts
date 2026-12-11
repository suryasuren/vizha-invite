import nextEnv from "@next/env";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { webhookInboxStatus } from "../../src/server/payments/inbox";

if (process.argv.length !== 2) throw Error("This check takes no arguments.");
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
const pool = createPool(config);
try {
  await assertDatabaseIdentity(pool, config);
  await assertDatabaseSchema(pool);
  const queue = await webhookInboxStatus(pool);
  const unhealthy = queue.some(
    (row) =>
      row.state === "dead" ||
      (row.state !== "processed" && row.oldest_seconds > 120),
  );
  console.log(
    JSON.stringify({
      status: unhealthy ? "FAIL" : "PASS",
      environment: config.environment,
      queue,
    }),
  );
  if (unhealthy) process.exitCode = 1;
} catch {
  console.error(
    JSON.stringify({
      status: "UNAVAILABLE",
      message: "Webhook queue inspection failed.",
    }),
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
