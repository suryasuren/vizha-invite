import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:net";
import { createReadStream } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
  appendFile,
} from "node:fs/promises";
import { resolve, join, sep } from "node:path";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import nextEnv from "@next/env";
import { databaseSnapshot } from "../../src/server/database/recovery-snapshot";
import { assertDatabaseIdentity } from "../../src/server/database/pool";
import { backendConfig } from "../../src/server/environment";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { backupIdentity, decryptBackup } from "./backup-encryption.mjs";

if (process.argv[2] !== "--rehearse" || process.argv.length !== 3)
  throw Error(
    "Use --rehearse to restore the approved private backup into a temporary local PostgreSQL cluster.",
  );
nextEnv.loadEnvConfig(process.cwd(), true);
const sourceConfig = backendConfig();
assert.equal(sourceConfig.environment, "staging");
const pointer = JSON.parse(
  await readFile(".local/staging/pre-migration-backup.json", "utf8"),
);
const root = await realpath(".local/backups");
const archive = await realpath(pointer.archive),
  manifestPath = await realpath(pointer.manifest);
assert(archive.startsWith(root + sep) && manifestPath.startsWith(root + sep));
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
assert.equal(manifest.databaseId, sourceConfig.databaseId);
const hash = createHash("sha256");
for await (const chunk of createReadStream(archive)) hash.update(chunk);
assert.equal(hash.digest("hex"), manifest.sha256);
const binary = (name: string) =>
  process.env.PG_BIN_DIRECTORY
    ? join(process.env.PG_BIN_DIRECTORY, name)
    : name;
const run = promisify(execFile);
await mkdir(".local/restores", { recursive: true, mode: 0o700 });
const directory = await mkdtemp(resolve(".local/restores/staging-"));
const data = join(directory, "data");
// macOS limits Unix socket paths to 103 bytes; mkdtemp keeps this socket private.
const socket = await mkdtemp("/tmp/vizha-restore-");
const port = await new Promise<number>((accept, reject) => {
  const server = createServer();
  server.on("error", reject);
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    assert(address && typeof address !== "string");
    server.close(() => accept(address.port));
  });
});
const password = randomBytes(32).toString("hex");
const passwordFile = join(directory, "password");
await writeFile(passwordFile, password, { mode: 0o600 });
await mkdir("performance-results/backend", { recursive: true });
const report = "performance-results/backend/staging-restore.json";
await writeFile(report, JSON.stringify({ status: "INCOMPLETE" }));
let started = false;
let success: Record<string, unknown> | undefined;
let admin: pg.Pool | undefined, application: pg.Pool | undefined;
const began = performance.now();
const decrypted = join(directory, "verified-recovery.dump");
try {
  let restoreArchive = archive;
  if (manifest.encryption) {
    assert.equal(manifest.encryption.format, "age-v1");
    const identity = await backupIdentity();
    try {
      await decryptBackup(archive, decrypted, identity);
    } finally {
      identity.fill(0);
    }
    restoreArchive = decrypted;
  }
  await run(
    binary("initdb"),
    [
      "--pgdata",
      data,
      "--username",
      "rehearsal_admin",
      "--pwfile",
      passwordFile,
      "--auth-local=trust",
      "--auth-host=scram-sha-256",
      "--encoding=UTF8",
      "--no-locale",
    ],
    { timeout: 30000 },
  );
  const setting = (value: string) => "'" + value.replaceAll("'", "''") + "'";
  await appendFile(
    join(data, "postgresql.conf"),
    `\nlisten_addresses='127.0.0.1'\nport=${port}\nunix_socket_directories=${setting(socket)}\ntimezone='UTC'\nlog_min_error_statement=panic\n`,
  );
  await run(
    binary("pg_ctl"),
    ["-D", data, "-l", join(directory, "server.log"), "-w", "start"],
    { timeout: 30000 },
  );
  started = true;
  admin = new pg.Pool({
    host: socket,
    port,
    user: "rehearsal_admin",
    database: "postgres",
    max: 1,
  });
  for (const role of [
    "vizha_staging_app",
    "vizha_staging_migrations",
    "anon",
    "authenticated",
    "service_role",
    "postgres",
    "supabase_admin",
  ]) {
    assert.match(role, /^[a-z_]+$/);
    await admin.query(
      `CREATE ROLE "${role}" ${role.startsWith("vizha_") ? `LOGIN PASSWORD '${password}'` : "NOLOGIN"}`,
    );
  }
  await admin.query("DROP SCHEMA public CASCADE");
  const restoreStarted = performance.now();
  await run(
    binary("pg_restore"),
    [
      "--exit-on-error",
      "--single-transaction",
      "--dbname=postgres",
      restoreArchive,
    ],
    {
      env: {
        PATH: process.env.PATH,
        PGHOST: socket,
        PGPORT: String(port),
        PGUSER: "rehearsal_admin",
        PGDATABASE: "postgres",
      },
      timeout: 120000,
      maxBuffer: 1024 * 1024,
    },
  );
  const restoreMs = Math.round(performance.now() - restoreStarted);
  const client = await admin.connect();
  try {
    const restored = await databaseSnapshot(client);
    assert.deepEqual(
      restored,
      manifest.snapshot,
      "Restored data, schema or permissions differ from the backup snapshot",
    );
  } finally {
    client.release();
  }
  const databaseId = randomUUID();
  await admin.query(
    "UPDATE deployment_identity SET instance_id=$1 WHERE singleton=true",
    [databaseId],
  );
  const direct = new URL(
    `postgresql://vizha_staging_migrations:${password}@127.0.0.1:${port}/postgres`,
  );
  const url = new URL(direct);
  url.username = "vizha_staging_app";
  const env = {
    ...process.env,
    APP_ENV: "staging",
    STAGING_APP_ORIGIN: "http://127.0.0.1:5176",
    STAGING_DATABASE_URL: url.toString(),
    STAGING_DATABASE_DIRECT_URL: direct.toString(),
    STAGING_DATABASE_ID: databaseId,
    STAGING_DATABASE_ROLE: "vizha_staging_app",
    STAGING_DATABASE_CA: "",
    STAGING_AUTH_SECRET: randomBytes(32).toString("hex"),
  };
  // Exercise forward migration of the actual older staging backup, only on the clone.
  await run(
    process.execPath,
    ["node_modules/tsx/dist/cli.mjs", "scripts/backend/migrate.ts"],
    { env, timeout: 60000, maxBuffer: 1024 * 1024 },
  );
  application = new pg.Pool({ connectionString: url.toString(), max: 1 });
  const cloneConfig = backendConfig(env);
  await assert.rejects(
    assertDatabaseIdentity(application, {
      ...cloneConfig,
      databaseId: manifest.databaseId,
    }),
  );
  await assertDatabaseIdentity(application, cloneConfig);
  await assertDatabaseSchema(application);
  await assert.rejects(
    application.query("UPDATE products SET name=name WHERE false"),
  );
  await application.query("SELECT 1 FROM orders LIMIT 1");
  success = {
    status: "PASS",
    scope:
      "actual hosted Staging backup restored into an isolated password-protected local PostgreSQL cluster",
    sourceVersion: manifest.serverVersion,
    tables: manifest.snapshot.data.length,
    archiveBytes: manifest.bytes,
    archiveEncryption: manifest.encryption?.format || "legacy-plaintext",
    restoreMs,
    dataSchemaPermissions: "matched",
    identityRotation: "verified",
    forwardMigrations: "verified on clone",
    productionRpoRto: "not established",
  };
} catch (error) {
  await writeFile(
    report,
    JSON.stringify(
      {
        status: "FAIL",
        phase: "isolated restore rehearsal",
        kind: error instanceof Error ? error.name : "unknown",
      },
      null,
      2,
    ),
  );
  // Diagnostics stay private: restore errors can contain row contents.
  await writeFile(
    join(directory, "failure.log"),
    error instanceof Error ? error.stack || error.message : "unknown",
    { mode: 0o600 },
  );
  console.error(
    "Staging restore rehearsal failed; private diagnostics retained.",
  );
  process.exitCode = 1;
} finally {
  await rm(decrypted, { force: true });
  try {
    await application?.end();
    await admin?.end();
    if (started)
      await run(binary("pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], {
        timeout: 30000,
      });
    await rm(socket, { recursive: true, force: true });
    if (!process.exitCode)
      await rm(directory, { recursive: true, force: true });
  } catch {
    await writeFile(
      report,
      JSON.stringify({
        status: "FAIL",
        phase: "rehearsal cleanup; inspect the private clone directory",
      }),
    );
    console.error(
      "Staging restore cleanup failed; the rehearsal is not accepted.",
    );
    process.exitCode = 1;
  }
}
if (success && !process.exitCode) {
  await writeFile(
    report,
    JSON.stringify(
      { ...success, totalMs: Math.round(performance.now() - began) },
      null,
      2,
    ),
  );
  console.log(
    "Staging backup restored; data/schema/permissions matched, identity rotated, forward migrations verified, clone cleaned up.",
  );
}
