import { seedTestCatalogue } from "./seed-test-catalogue";
import nextEnv from "@next/env";
import { spawnSync } from "node:child_process";
import { withIsolatedTestDatabase } from "./isolated-test-database";
nextEnv.loadEnvConfig(process.cwd(), true);
if (process.env.APP_ENV && process.env.APP_ENV !== "staging")
  throw Error("Backend tests are staging-only.");
const isolation = spawnSync(
  process.execPath,
  [
    "node_modules/tsx/dist/cli.mjs",
    "scripts/testing/test-database-rehearsal.ts",
  ],
  { env: process.env, stdio: "inherit" },
);
if (isolation.error || isolation.status !== 0)
  process.exit(isolation.status || 1);
await withIsolatedTestDatabase(async (env) => {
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
      "tests/backend/schema.test.ts",
      "tests/backend/http-contracts.test.ts",
      "tests/backend/pagination.test.ts",
      "tests/backend/pagination-rehearsal.test.ts",
      "tests/backend/auth-commerce.test.ts",
      "tests/backend/catalogue.test.ts",
      "tests/backend/template-revisions.test.ts",
      "tests/backend/test-catalogue.test.ts",
      "tests/backend/delivery-jobs.test.ts",
      "tests/backend/delivery-download.test.ts",
      "tests/backend/maintenance.test.ts",
      "tests/backend/webhook-inbox.test.ts",
      "tests/backend/recovery.test.ts",
      "tests/backend/photo-uploads.test.ts",
      "tests/backend/admin-templates.test.ts",
      "tests/backend/admin-roles.test.ts",
      "tests/backend/admin-translations.test.ts",
      "tests/backend/admin-template-lifecycle.test.ts",
      "tests/backend/payment-operations.test.ts",
    ],
    { env, stdio: "inherit" },
  );
  process.exitCode = test.error || test.status === null ? 1 : test.status;
}, "backend");
