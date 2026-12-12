import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import pg from "pg";
import nextEnv from "@next/env";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import {
  generatedTestDatabase,
  withIsolatedTestDatabase,
} from "./isolated-test-database";
import { localPostgresHost } from "./local-test-environment";

nextEnv.loadEnvConfig(process.cwd(), true);
const cleanupReport =
  "performance-results/backend/rehearsal-database-isolation.json";
const readCleanupReport = async () =>
  JSON.parse(await readFile(cleanupReport, "utf8"));
if (process.argv.includes("--crash-fixture")) {
  await withIsolatedTestDatabase(async (env) => {
    console.log(
      JSON.stringify({
        database: new URL(env.STAGING_DATABASE_URL!).pathname.slice(1),
        pid: process.pid,
      }),
    );
    await new Promise(() => setInterval(() => {}, 1000));
  }, "rehearsal");
  process.exit(0);
}
const identity = randomUUID();
const valid = `postgresql://vizha_staging_app:fixture@127.0.0.1:55432/vizha_test_${identity.replaceAll("-", "")}`;
assert(generatedTestDatabase(valid, identity));
for (const value of [
  valid.replace("127.0.0.1", "database.example.com"),
  valid.replace("55432", "5432"),
  valid.replace("vizha_test_", "production_"),
  valid.replace("vizha_staging_app", "postgres"),
  valid + "?sslmode=disable",
  valid + "#fragment",
])
  assert.equal(generatedTestDatabase(value, identity), false);
assert.equal(generatedTestDatabase(valid, randomUUID()), false);

const admin = new pg.Pool({
  host: localPostgresHost(),
  port: 55432,
  user: "vizha_local_admin",
  database: "postgres",
  max: 1,
});
const created: string[] = [];
try {
  const preserved = (
    await admin.query(
      "SELECT oid,datname FROM pg_database WHERE datname IN ('vizha_staging','vizha_staging_test') ORDER BY datname",
    )
  ).rows;
  for (const fail of [false, true]) {
    const execute = withIsolatedTestDatabase(async (env) => {
      const config = backendConfig(env);
      const pool = createPool(config);
      created.push(new URL(config.databaseURL).pathname.slice(1));
      const running = await readCleanupReport();
      assert.equal(running.status, "INCOMPLETE");
      assert.equal(running.removed, false);
      assert.equal(running.database, created.at(-1));
      try {
        await assertDatabaseIdentity(pool, config);
        await pool.query(
          'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
          [
            randomUUID(),
            "Generated fixture",
            `${randomUUID()}@example.invalid`,
          ],
        );
        if (!fail) {
          await withIsolatedTestDatabase(async () => {
            await assertDatabaseIdentity(pool, config);
          });
          await assertDatabaseIdentity(pool, config);
        }
        if (fail) throw Error("EXPECTED_SYNTHETIC_FAILURE");
      } finally {
        await pool.end();
      }
    }, "rehearsal");
    if (fail) await assert.rejects(execute, /EXPECTED_SYNTHETIC_FAILURE/);
    else await execute;
    const cleaned = await readCleanupReport();
    assert.equal(cleaned.status, "PASS");
    assert.equal(cleaned.database, created.at(-1));
    assert.equal(
      (
        await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [
          created.at(-1),
        ])
      ).rowCount,
      0,
    );
  }
  assert.equal(new Set(created).size, 2);
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/testing/test-database-rehearsal.ts",
      "--crash-fixture",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let crashed: { database: string; pid: number };
  try {
    crashed = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Crash fixture did not become ready.")),
        15000,
      );
      let output = "";
      child.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.stdout.on("data", (bytes) => {
        output += bytes;
        if (!output.includes("\n")) return;
        clearTimeout(timer);
        try {
          resolve(JSON.parse(output.split("\n")[0]));
        } catch {
          reject(Error("Invalid crash fixture report."));
        }
      });
    });
    assert.equal(crashed.pid, child.pid);
    assert.match(crashed.database, /^vizha_test_[a-f0-9]{32}$/);
    const stopped = once(child, "exit");
    child.kill("SIGKILL");
    await stopped;
    const interrupted = await readCleanupReport();
    assert.equal(interrupted.status, "INCOMPLETE");
    assert.equal(interrupted.database, crashed.database);
    assert.equal(interrupted.removed, false);
    assert.equal(
      (
        await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [
          crashed.database,
        ])
      ).rowCount,
      1,
    );
    await withIsolatedTestDatabase(async () => {
      assert.equal(
        (
          await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [
            crashed.database,
          ])
        ).rowCount,
        0,
      );
    });
  } finally {
    if (child.exitCode === null && child.signalCode === null)
      child.kill("SIGKILL");
  }
  assert.deepEqual(
    (
      await admin.query(
        "SELECT oid,datname FROM pg_database WHERE datname IN ('vizha_staging','vizha_staging_test') ORDER BY datname",
      )
    ).rows,
    preserved,
  );
  await mkdir("performance-results/backend", { recursive: true });
  const report = {
    status: "PASS",
    generatedDatabases: 5,
    cleanupAfterSuccess: true,
    cleanupAfterFailure: true,
    cleanupAfterForcedProcessExit: true,
    activeConcurrentRunPreserved: true,
    existingDatabasesPreserved: true,
    malformedTargetsRejected: 7,
    staleCleanupSuccessCannotSurviveANewOrInterruptedRun: true,
    scope:
      "Local synthetic databases only; no hosted connection and no disabled business immutability triggers.",
  };
  await writeFile(
    "performance-results/backend/test-database-isolation.json",
    JSON.stringify(report, null, 2),
  );
  console.log(report);
} finally {
  await admin.end();
}
