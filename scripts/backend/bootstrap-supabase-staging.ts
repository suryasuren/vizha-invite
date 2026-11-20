import nextEnv from "@next/env";
import { readFile, writeFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

nextEnv.loadEnvConfig(process.cwd(), true);
const projectRef = process.argv
  .find((v) => v.startsWith("--project-ref="))
  ?.split("=")[1];
if (
  (process.env.APP_ENV || "staging") !== "staging" ||
  !/^[a-z]{20}$/.test(projectRef || "")
)
  throw Error(
    "Provide the explicitly selected Staging project with --project-ref=... .",
  );
if (projectRef === process.env.PRODUCTION_SUPABASE_PROJECT_REF)
  throw Error("This project is reserved for Production.");
const host = `db.${projectRef}.supabase.co`;
const path = ".local/staging/hosted-database.json";
type Prepared = {
  projectRef: string;
  databaseId: string;
  authSecret: string;
  appPassword: string;
  migrationPassword: string;
};
let prepared: Prepared;
try {
  prepared = JSON.parse(await readFile(path, "utf8"));
  if (prepared.projectRef !== projectRef)
    throw Error("Prepared project mismatch.");
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  prepared = {
    projectRef: projectRef!,
    databaseId: randomUUID(),
    authSecret: randomBytes(48).toString("base64url"),
    appPassword: randomBytes(32).toString("hex"),
    migrationPassword: randomBytes(32).toString("hex"),
  };
  // Persist generated credentials before any database change so a retry can recover.
  await writeFile(path, JSON.stringify(prepared, null, 2) + "\n", {
    mode: 0o600,
    flag: "wx",
  });
}
if (
  ![prepared.appPassword, prepared.migrationPassword].every((v) =>
    /^[a-f0-9]{64}$/.test(v),
  )
)
  throw Error("Invalid prepared credentials.");
const ca = await readFile(".local/staging/supabase-ca.crt", "utf8");
const password = (
  await readFile(".local/staging/supabase-db-password.txt", "utf8")
).replace(/\r?\n$/, "");
if (!password || /[\r\n]/.test(password))
  throw Error(
    "A single database password is required in the private password file.",
  );
const pool = new pg.Pool({
  host,
  port: 5432,
  database: "postgres",
  user: "postgres",
  password,
  ssl: { rejectUnauthorized: true, ca },
  max: 1,
  connectionTimeoutMillis: 10000,
  statement_timeout: 15000,
});
let client: pg.PoolClient | undefined;
try {
  client = await pool.connect();
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(889012349)");
  const identity = await client.query(
    "SELECT to_regclass('public.deployment_identity') AS name",
  );
  if (identity.rows[0].name) {
    const existing = await client.query(
      "SELECT environment,instance_id FROM public.deployment_identity WHERE singleton=true",
    );
    if (
      existing.rows[0]?.environment !== "staging" ||
      existing.rows[0]?.instance_id !== prepared.databaseId
    )
      throw Error("Database identity does not match this Staging setup.");
    console.log(
      "Staging bootstrap already exists; credentials and data preserved.",
    );
  } else {
    const tables = await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' LIMIT 1",
    );
    const roles = await client.query(
      "SELECT rolname FROM pg_roles WHERE rolname IN ('vizha_staging_app','vizha_staging_migrations')",
    );
    if (tables.rowCount || roles.rowCount)
      throw Error(
        "Refusing to bootstrap an existing application schema or roles.",
      );
    if (!process.argv.includes("--apply")) {
      console.log(
        "Preflight passed: empty Staging schema, TLS verified. Use --apply to create isolated roles and identity.",
      );
      await client.query("ROLLBACK");
      process.exitCode = 0;
    } else {
      // Only generated hexadecimal passwords enter these DDL statements.
      await client.query(
        `CREATE ROLE vizha_staging_app LOGIN PASSWORD '${prepared.appPassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
      );
      await client.query(
        `CREATE ROLE vizha_staging_migrations LOGIN PASSWORD '${prepared.migrationPassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
      );
      // Transaction poolers do not preserve connection startup timeout settings.
      await client.query(
        "ALTER ROLE vizha_staging_app SET statement_timeout='15s'",
      );
      await client.query(
        "ALTER ROLE vizha_staging_app SET idle_in_transaction_session_timeout='15s'",
      );
      await client.query("GRANT vizha_staging_migrations TO postgres");
      await client.query("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
      await client.query("GRANT USAGE ON SCHEMA public TO vizha_staging_app");
      await client.query(
        "GRANT USAGE,CREATE ON SCHEMA public TO vizha_staging_migrations",
      );
      await client.query("SET LOCAL ROLE vizha_staging_migrations");
      await client.query(
        "CREATE TABLE public.deployment_identity (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), environment text NOT NULL CHECK(environment IN ('staging','production')), instance_id uuid NOT NULL UNIQUE)",
      );
      await client.query(
        "INSERT INTO public.deployment_identity(singleton,environment,instance_id) VALUES(true,'staging',$1)",
        [prepared.databaseId],
      );
      await client.query(
        "ALTER TABLE public.deployment_identity ENABLE ROW LEVEL SECURITY",
      );
      await client.query(
        "REVOKE ALL ON public.deployment_identity FROM PUBLIC,anon,authenticated,service_role",
      );
      await client.query("COMMIT");
      console.log(
        "Created Staging roles and environment identity. Runtime credentials have no schema creation or admin privileges.",
      );
    }
  }
  if (identity.rows[0].name) await client.query("COMMIT");
} catch (error) {
  await client?.query("ROLLBACK").catch(() => {});
  // PostgreSQL errors can contain query text; never print credential-bearing DDL.
  console.error("Staging bootstrap failed; uncommitted changes rolled back.", {
    code: (error as NodeJS.ErrnoException).code || "BOOTSTRAP_GUARD",
  });
  process.exitCode = 1;
} finally {
  client?.release();
  await pool.end();
}
