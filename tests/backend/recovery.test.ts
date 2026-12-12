import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import { localPostgresHost } from "../../scripts/testing/local-test-environment";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm, stat, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pg from "pg";
import { databaseSnapshot as snapshot } from "../../src/server/database/recovery-snapshot";
import { backendConfig } from "../../src/server/environment";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import {
  encryptBackupProcess,
  decryptBackup,
} from "../../scripts/database/backup-encryption.mjs";
import {
  createPool,
  assertDatabaseIdentity,
  transaction,
} from "../../src/server/database/pool";

const execute = promisify(execFile);

test(
  "encrypted native PostgreSQL backup restores data, schema and access controls into an isolated database",
  { timeout: 120000 },
  async () => {
    const config = backendConfig();
    const source = new URL(config.directURL);
    assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
    assert.equal(source.hostname, "127.0.0.1");
    assert.equal(source.port, "55432");
    assert.equal(source.pathname, "/" + testDatabaseName());
    assert.equal(
      decodeURIComponent(source.username),
      "vizha_staging_migrations",
    );
    const databaseName = `vizha_restore_test_${randomUUID().replaceAll("-", "")}`;
    assert.match(databaseName, /^vizha_restore_test_[a-f0-9]{32}$/);
    const directory = await mkdtemp(join(tmpdir(), "vizha-restore-"));
    await mkdir("performance-results/backend", { recursive: true });
    await writeFile(
      "performance-results/backend/restore.json",
      JSON.stringify(
        {
          status: "FAIL",
          scope: "isolated local fixture database only",
          reason: "rehearsal has not completed",
        },
        null,
        2,
      ),
    );
    const archive = join(directory, "fixture.dump.age");
    const decrypted = join(directory, "verified-recovery.dump");
    let identity: Buffer | undefined;
    const admin = new pg.Pool({
      host: localPostgresHost(),
      port: 55432,
      user: "vizha_local_admin",
      database: "postgres",
    });
    const original = createPool(config, true);
    let restored: pg.Pool | undefined;
    let application: pg.Pool | undefined;
    let created = false;
    let collationFixtureCreated = false;
    const started = performance.now();
    const commandEnv = {
      PATH: process.env.PATH,
      PGHOST: source.hostname,
      PGPORT: source.port,
      PGUSER: decodeURIComponent(source.username),
      PGPASSWORD: decodeURIComponent(source.password),
      PGSSLMODE: "disable",
    };
    try {
      const generated = await execute(
        resolve(".local/tools/age/age-keygen"),
        [],
        { encoding: "buffer", timeout: 10000, maxBuffer: 4096 },
      );
      identity = generated.stdout;
      const recipient = /^# public key: (age1\w+)$/m.exec(
        identity.toString(),
      )?.[1];
      assert(recipient);
      await original.query(
        "CREATE TABLE snapshot_order_fixture(value text NOT NULL)",
      );
      collationFixtureCreated = true;
      await original.query(
        "INSERT INTO snapshot_order_fixture VALUES ('a'),('A'),('á'),('b'),('B'),('10'),('2')",
      );
      const before = await transaction(original, async (client) => {
        await client.query(
          "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
        );
        await client.query(
          "SET LOCAL idle_in_transaction_session_timeout='70s'",
        );
        const exported = (
          await client.query("SELECT pg_export_snapshot() AS id")
        ).rows[0].id;
        const before = await snapshot(client);
        try {
          await encryptBackupProcess(
            "pg_dump",
            [
              "--format=custom",
              "--dbname=" + testDatabaseName(),
              `--snapshot=${exported}`,
            ],
            commandEnv,
            archive,
            [recipient],
          );
        } catch {
          throw Error(
            "Isolated pg_dump failed; credentials and database contents are not logged.",
          );
        }
        return before;
      });
      const size = (await stat(archive)).size;
      assert(size > 0);
      assert.equal((await stat(archive)).mode & 0o077, 0);
      await decryptBackup(archive, decrypted, identity);
      identity.fill(0);
      await admin.query(
        `CREATE DATABASE "${databaseName}" OWNER vizha_staging_migrations TEMPLATE template0 LOCALE_PROVIDER icu ICU_LOCALE 'en-US'`,
      );
      created = true;
      const restoreStarted = performance.now();
      try {
        await execute(
          "pg_restore",
          [
            "--exit-on-error",
            "--single-transaction",
            `--dbname=${databaseName}`,
            decrypted,
          ],
          { env: commandEnv, timeout: 60000, maxBuffer: 1024 * 1024 },
        );
      } catch {
        throw Error(
          "Isolated pg_restore failed; credentials and database contents are not logged.",
        );
      }
      const restoreMs = Math.round(performance.now() - restoreStarted);
      const directURL = new URL(config.directURL);
      directURL.pathname = `/${databaseName}`;
      const applicationURL = new URL(config.databaseURL);
      applicationURL.pathname = directURL.pathname;
      const restoredConfig = {
        ...config,
        directURL: directURL.toString(),
        databaseURL: applicationURL.toString(),
      };
      restored = createPool(restoredConfig, true);
      const restoredClient = await restored.connect();
      try {
        await restoredClient.query("SET TIME ZONE 'Asia/Kolkata'");
        const after = await snapshot(restoredClient);
        assert.equal(
          (await restoredClient.query("SHOW TIME ZONE")).rows[0].TimeZone,
          "Asia/Kolkata",
        );
        for (const section of Object.keys(before) as (keyof typeof before)[]) {
          assert.equal(after[section].length, before[section].length, section);
          before[section].forEach((row, index) =>
            assert.deepEqual(
              after[section][index],
              row,
              `${section} row ${index}`,
            ),
          );
        }
      } finally {
        restoredClient.release();
      }
      const instance = randomUUID();
      await restored.query(
        "UPDATE deployment_identity SET instance_id=$1 WHERE singleton=true",
        [instance],
      );
      application = createPool(restoredConfig);
      await assert.rejects(
        assertDatabaseIdentity(application, restoredConfig),
        /identity mismatch/,
      );
      await assertDatabaseIdentity(application, {
        ...restoredConfig,
        databaseId: instance,
      });
      await assertDatabaseSchema(application);
      await assert.rejects(
        application.query("UPDATE products SET name=name WHERE false"),
      );
      const applicationTables = await application.query(
        "SELECT count(*)::int AS count FROM delivery_jobs",
      );
      assert.equal(
        applicationTables.rows[0].count,
        Number(before.data.find((row) => row.table === "delivery_jobs")!.count),
      );
      await mkdir("performance-results/backend", { recursive: true });
      await writeFile(
        "performance-results/backend/restore.json",
        JSON.stringify(
          {
            status: "PASS",
            scope: "isolated local fixture database only",
            tables: before.data.length,
            views: before.views.length,
            archiveBytes: size,
            archiveEncryption: "age-v1",
            restoreMs,
            totalMs: Math.round(performance.now() - started),
            dataSchemaPermissions: "matched",
            identityRotation: "verified",
            productionRpoRto: "not established",
          },
          null,
          2,
        ),
      );
    } finally {
      identity?.fill(0);
      await application?.end();
      await restored?.end();
      if (collationFixtureCreated)
        await original.query("DROP TABLE snapshot_order_fixture");
      await original.end();
      try {
        if (created)
          await admin.query(`DROP DATABASE "${databaseName}" WITH (FORCE)`);
      } finally {
        await admin.end();
        await rm(directory, { recursive: true, force: true });
      }
    }
  },
);
