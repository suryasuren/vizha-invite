import nextEnv from "@next/env";
import { spawnSync } from "node:child_process";
import { withIsolatedTestDatabase } from "./isolated-test-database";
nextEnv.loadEnvConfig(process.cwd(), true);
await withIsolatedTestDatabase(async (env) => {
  const result = spawnSync(
    process.execPath,
    [
      "node_modules/tsx/dist/cli.mjs",
      "--test",
      "tests/backend/admin-templates.test.ts",
      "tests/backend/admin-videos.test.ts",
      "tests/backend/admin-roles.test.ts",
      "tests/backend/admin-publication.test.ts",
      "tests/backend/admin-translations.test.ts",
      "tests/backend/admin-template-lifecycle.test.ts",
    ],
    { env, stdio: "inherit" },
  );
  if (result.status !== 0) throw Error("Admin backend tests failed");
});
