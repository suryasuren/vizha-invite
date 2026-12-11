import nextEnv from "@next/env";
import { writeFile } from "node:fs/promises";
import { getMigrations } from "better-auth/db/migration";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { createAuthentication } from "../../src/server/auth/factory";
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
if (config.environment !== "staging")
  throw Error("Generate schemas only against an empty Staging database.");
const pool = createPool(config, true);
try {
  const auth = createAuthentication(config, pool, async () => {
    throw Error("Schema generation cannot send email");
  });
  const plan = await getMigrations(auth.options);
  const sql = await plan.compileMigrations();
  await writeFile(
    "src/server/database/migrations/001_auth.sql",
    `-- Better Auth 1.7.23; generated from the configured models. Review before migration.\n${sql}\n`,
    { flag: "wx" },
  );
  console.log("Generated versioned authentication SQL; no schema was applied.");
} finally {
  await pool.end();
}
