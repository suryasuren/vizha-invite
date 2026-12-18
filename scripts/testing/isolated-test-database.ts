import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, readdir, lstat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";
import {
  localPostgresHost,
  useLocalStagingForTests,
} from "./local-test-environment";

const runDirectory = () => resolve(".local/staging/test-runs");

async function reapStoppedRuns(admin: pg.Pool) {
  const directory = runDirectory();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const info = await lstat(directory);
  assert(info.isDirectory() && !info.isSymbolicLink() && !(info.mode & 0o077));
  assert.equal(info.uid, process.getuid?.());
  await admin.query("SELECT pg_advisory_lock(889013351)");
  try {
    for (const file of await readdir(directory)) {
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json$/.test(file))
        continue;
      const path = resolve(directory, file);
      const stat = await lstat(path);
      assert(stat.isFile() && !stat.isSymbolicLink() && !(stat.mode & 0o077));
      assert.equal(stat.uid, process.getuid?.());
      const record = JSON.parse(await readFile(path, "utf8"));
      if (record.state !== "ACTIVE") continue;
      const name = `vizha_test_${file.slice(0, -5).replaceAll("-", "")}`;
      assert.equal(record.database, name);
      assert(Number.isSafeInteger(record.pid) && record.pid > 0);
      assert(Number.isSafeInteger(record.oid) && record.oid > 0);
      try {
        process.kill(record.pid, 0);
        continue;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") continue;
      }
      const row = (
        await admin.query(
          "SELECT oid,pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname=$1",
          [name],
        )
      ).rows[0];
      if (row) {
        assert.equal(
          row.oid,
          record.oid,
          "Stopped-run database was replaced; refusing cleanup.",
        );
        assert.equal(row.owner, "vizha_staging_migrations");
        await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
      }
      await writeFile(
        path,
        JSON.stringify({
          ...record,
          state: "REMOVED",
          removed: true,
          recoveredAfterProcessExit: true,
        }),
        { mode: 0o600 },
      );
    }
  } finally {
    await admin.query("SELECT pg_advisory_unlock(889013351)");
  }
}

export function generatedTestDatabase(value: string, identity: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(identity))
    return false;
  try {
    const url = new URL(value);
    return (
      ["postgres:", "postgresql:"].includes(url.protocol) &&
      url.hostname === "127.0.0.1" &&
      url.port === "55432" &&
      url.pathname === `/vizha_test_${identity.replaceAll("-", "")}` &&
      ["vizha_staging_app", "vizha_staging_migrations"].includes(
        url.username,
      ) &&
      Boolean(url.password) &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

export function testDatabaseName(env: NodeJS.ProcessEnv = process.env) {
  const identity = env.STAGING_DATABASE_ID || "";
  assert.equal(env.APP_ENV, "staging");
  assert.equal(env.VIZHA_BACKEND_TEST, "true");
  for (const key of ["STAGING_DATABASE_URL", "STAGING_DATABASE_DIRECT_URL"])
    assert(
      generatedTestDatabase(env[key] || "", identity),
      "Expected this run's generated local database.",
    );
  return `vizha_test_${identity.replaceAll("-", "")}`;
}

export async function withIsolatedTestDatabase<T>(
  run: (env: NodeJS.ProcessEnv) => Promise<T>,
  reportName?: "backend" | "browser" | "quality" | "rehearsal",
) {
  if (process.env.APP_ENV && process.env.APP_ENV !== "staging")
    throw Error("Temporary test databases are local staging only.");
  const env = { ...process.env };
  const identity = randomUUID();
  const name = `vizha_test_${identity.replaceAll("-", "")}`;
  assert.match(name, /^vizha_test_[a-f0-9]{32}$/);
  const output = reportName
    ? resolve(
        "performance-results",
        reportName === "quality" ? "quality" : "backend",
      )
    : undefined;
  const reportPath =
    output && resolve(output, `${reportName}-database-isolation.json`);
  if (output && reportPath) {
    await mkdir(output, { recursive: true });
    await writeFile(
      reportPath,
      JSON.stringify(
        {
          state: "RUNNING",
          status: "INCOMPLETE",
          database: name,
          removed: false,
          startedAt: new Date().toISOString(),
          scope:
            "Database cleanup only; this invocation has not completed cleanup.",
        },
        null,
        2,
      ),
    );
  }
  await useLocalStagingForTests(env);
  for (const key of ["STAGING_DATABASE_URL", "STAGING_DATABASE_DIRECT_URL"]) {
    const url = new URL(env[key]!);
    url.pathname = `/${name}`;
    env[key] = url.toString();
    assert(generatedTestDatabase(env[key], identity));
  }
  Object.assign(env, {
    APP_ENV: "staging",
    VIZHA_BACKEND_TEST: "true",
    STAGING_DATABASE_ID: identity,
    STAGING_APP_ORIGIN: "http://127.0.0.1:5173",
    STAGING_ADMIN_STORAGE_BUCKET: "",
    VIZHA_SCHEDULER: "false",
    PATH:
      env.VIZHA_REAL_CLAMAV === "true"
        ? env.PATH
        : resolve("scripts/testing/scanner") + ":" + env.PATH,
    STAGING_RESEND_API_KEY: "",
    STAGING_EMAIL_ALLOWLIST: "",
  });
  const admin = new pg.Pool({
    host: localPostgresHost(),
    port: 55432,
    user: "vizha_local_admin",
    database: "postgres",
    connectionTimeoutMillis: 5000,
    max: 1,
  });
  let created = false;
  let oid: number | undefined;
  const recordPath = resolve(runDirectory(), `${identity}.json`);
  try {
    await reapStoppedRuns(admin);
    await admin.query(
      `CREATE DATABASE "${name}" OWNER vizha_staging_migrations`,
    );
    created = true;
    oid = (
      await admin.query("SELECT oid FROM pg_database WHERE datname=$1", [name])
    ).rows[0].oid;
    await writeFile(
      recordPath,
      JSON.stringify({
        state: "ACTIVE",
        database: name,
        oid,
        pid: process.pid,
        createdAt: new Date().toISOString(),
      }),
      { mode: 0o600, flag: "wx" },
    );
    const migrate = spawnSync(
      process.execPath,
      [
        "node_modules/tsx/dist/cli.mjs",
        "scripts/database/migrate.ts",
        "--initialize",
      ],
      { env, stdio: "pipe", timeout: 60000 },
    );
    if (migrate.error || migrate.status !== 0)
      throw Error("Temporary test database migration failed.");
    return await run(env);
  } finally {
    try {
      if (created) {
        const row = (
          await admin.query("SELECT oid FROM pg_database WHERE datname=$1", [
            name,
          ])
        ).rows[0];
        assert.equal(
          row?.oid,
          oid,
          "Temporary database identity changed; refusing cleanup.",
        );
        await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
        assert.equal(
          (
            await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [
              name,
            ])
          ).rowCount,
          0,
        );
        const report = {
          state: "REMOVED",
          status: "PASS",
          database: name,
          removed: true,
          scope:
            "Database cleanup only; test results are reported separately. Only this generated local database was removed; existing databases were preserved.",
        };
        await writeFile(recordPath, JSON.stringify(report), { mode: 0o600 });
        if (reportPath) {
          await writeFile(reportPath, JSON.stringify(report, null, 2));
        }
      }
    } finally {
      await admin.end();
    }
  }
}
