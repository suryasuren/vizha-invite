import nextEnv from "@next/env";
import { mkdir, writeFile, stat, rm } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { resolve } from "node:path";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { databaseSnapshot } from "../../src/server/database/recovery-snapshot";
import {
  backupRecipients,
  encryptBackupProcess,
} from "./backup-encryption.mjs";

nextEnv.loadEnvConfig(process.cwd(), true);
if (
  process.argv.length !== 3 ||
  !["--check", "--create"].includes(process.argv[2])
)
  throw Error(
    "Choose --check (read-only) or --create (private local staging backup).",
  );
const config = backendConfig();
const recipients = process.argv[2] === "--create" ? backupRecipients() : [];
if (config.environment !== "staging")
  throw Error("This command only backs up Staging.");
const pool = createPool(config, true);
const client = await pool.connect();
let directory: string | undefined;
try {
  const identity = (
    await client.query(
      "SELECT environment,instance_id FROM deployment_identity WHERE singleton=true",
    )
  ).rows;
  if (
    identity.length !== 1 ||
    identity[0].environment !== "staging" ||
    identity[0].instance_id !== config.databaseId
  )
    throw Error("Staging identity mismatch.");
  const version = (
    await client.query("SELECT current_setting('server_version') AS version")
  ).rows[0].version;
  if (process.argv[2] === "--check") {
    console.log(
      JSON.stringify({
        stagingIdentityVerified: true,
        serverVersion: version,
        writes: false,
      }),
    );
  } else {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    // Keep the exported snapshot alive for the bounded 120s pg_dump/age pipeline.
    await client.query(
      "SET LOCAL idle_in_transaction_session_timeout = '135s'",
    );
    const exported = (await client.query("SELECT pg_export_snapshot() AS id"))
      .rows[0].id;
    const snapshot = await databaseSnapshot(client);
    directory = resolve(".local/backups", `staging-${randomUUID()}`);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const archive = resolve(directory, "database.dump.age");
    const ca = resolve(directory, "ca.pem");
    if (!config.databaseCA)
      throw Error(
        "A trusted database CA is required for native backup TLS verification.",
      );
    await writeFile(ca, config.databaseCA, { mode: 0o600, flag: "wx" });
    const url = new URL(config.directURL);
    const env = {
      PATH: process.env.PATH,
      PGHOST: url.hostname,
      PGPORT: url.port || "5432",
      PGDATABASE: url.pathname.slice(1),
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
      PGSSLMODE: "verify-full",
      PGSSLROOTCERT: ca,
      PGCONNECT_TIMEOUT: "10",
    };
    await encryptBackupProcess(
      process.env.PG_DUMP_BINARY || "pg_dump",
      ["--format=custom", "--schema=public", `--snapshot=${exported}`],
      env,
      archive,
      recipients,
    );
    await client.query("COMMIT");
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(archive)) hash.update(chunk);
    const evidence = {
      createdAt: new Date().toISOString(),
      serverVersion: version,
      databaseId: config.databaseId,
      bytes: (await stat(archive)).size,
      sha256: hash.digest("hex"),
      snapshot,
      encryption: { format: "age-v1", recipients },
    };
    await writeFile(
      resolve(directory, "manifest.json"),
      JSON.stringify(evidence, null, 2),
      { mode: 0o600, flag: "wx" },
    );
    await mkdir(".local/staging", { recursive: true });
    await writeFile(
      ".local/staging/pre-migration-backup.json",
      JSON.stringify({
        archive,
        manifest: resolve(directory, "manifest.json"),
      }),
      { mode: 0o600 },
    );
    console.log(
      JSON.stringify({
        stagingBackupCreated: true,
        tables: snapshot.data.length,
        bytes: evidence.bytes,
        directory,
      }),
    );
  }
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  if (directory) await rm(directory, { recursive: true, force: true });
  console.error("Staging backup failed; no migration was performed.", {
    kind: error instanceof Error ? error.name : "unknown",
  });
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
