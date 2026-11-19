import { seedTestCatalogue } from "./seed-test-catalogue";
import nextEnv from "@next/env";
import pg from "pg";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { useLocalStagingForTests } from "./local-test-environment";
nextEnv.loadEnvConfig(process.cwd(), true);
if (process.env.APP_ENV && process.env.APP_ENV !== "staging")
  throw Error("Backend tests are staging-only.");
await useLocalStagingForTests();
const source = new URL(process.env.STAGING_DATABASE_URL || "");
if (source.hostname !== "127.0.0.1" || source.port !== "55432")
  throw Error(
    "Integration tests require the isolated local Staging PostgreSQL instance.",
  );
const admin = new pg.Pool({
  host: resolve(".local/staging"),
  port: 55432,
  user: "vizha_local_admin",
  database: "postgres",
});
try {
  if (
    !(
      await admin.query(
        "SELECT 1 FROM pg_database WHERE datname='vizha_staging_test'",
      )
    ).rowCount
  )
    await admin.query(
      "CREATE DATABASE vizha_staging_test OWNER vizha_staging_migrations",
    );
} finally {
  await admin.end();
}
const path = resolve(".local/staging/test-id");
let id: string;
try {
  id = (await readFile(path, "utf8")).trim();
} catch {
  id = randomUUID();
  await writeFile(path, id, { mode: 0o600 });
}
source.pathname = "/vizha_staging_test";
const direct = new URL(process.env.STAGING_DATABASE_DIRECT_URL || "");
direct.pathname = "/vizha_staging_test";
const env = {
  ...process.env,
  APP_ENV: "staging",
  STAGING_DATABASE_URL: source.toString(),
  STAGING_DATABASE_DIRECT_URL: direct.toString(),
  STAGING_DATABASE_ID: id,
  VIZHA_BACKEND_TEST: "true",
};
const migrate = spawnSync(
  process.execPath,
  [
    "node_modules/tsx/dist/cli.mjs",
    "scripts/backend/migrate.ts",
    "--initialize",
  ],
  { env, stdio: "inherit" },
);
if (migrate.error || migrate.status !== 0) process.exit(migrate.status || 1);
Object.assign(process.env, env);
await seedTestCatalogue();
const test = spawnSync(
  process.execPath,
  [
    "node_modules/tsx/dist/cli.mjs",
    "--test",
    "--test-concurrency=1",
    "tests/backend/transaction.test.ts",
    "tests/backend/failure-recovery.test.ts",
    "tests/backend/stateful-cart.test.ts",
    "tests/backend/quality-fixtures.test.ts",
    "tests/backend/schema.test.ts",
    "tests/backend/http-contracts.test.ts",
    "tests/backend/catalogue-cache.test.ts",
    "tests/backend/pagination.test.ts",
    "tests/backend/pagination-rehearsal.test.ts",
    "tests/backend/auth-commerce.test.ts",
    "tests/backend/catalogue.test.ts",
    "tests/backend/template-revisions.test.ts",
    "tests/backend/test-catalogue.test.ts",
    "tests/backend/delivery-jobs.test.ts",
    "tests/backend/maintenance.test.ts",
    "tests/backend/webhook-inbox.test.ts",
    "tests/backend/recovery.test.ts",
    "tests/backend/photo-uploads.test.ts",
  ],
  { env, stdio: "inherit" },
);
process.exit(test.error || test.status === null ? 1 : test.status);
