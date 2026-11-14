import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import pg from "pg";
import nextEnv from "@next/env";
nextEnv.loadEnvConfig(process.cwd(), true);
if (process.env.APP_ENV && process.env.APP_ENV !== "staging")
  throw Error("Local setup is staging-only.");
const root = resolve(".local/staging");
const data = resolve(root, "postgres");
await mkdir(root, { recursive: true, mode: 0o700 });
let initialized = false;
try {
  await access(resolve(data, "PG_VERSION"));
  initialized = true;
} catch {}
if (!initialized)
  execFileSync(
    "initdb",
    [
      "-D",
      data,
      "--username=vizha_local_admin",
      "--auth-local=trust",
      "--auth-host=scram-sha-256",
      "--encoding=UTF8",
      "--no-locale",
    ],
    { stdio: "pipe" },
  );
let running = true;
try {
  execFileSync("pg_ctl", ["-D", data, "status"], { stdio: "pipe" });
} catch {
  running = false;
}
if (!running)
  execFileSync(
    "pg_ctl",
    [
      "-D",
      data,
      "-l",
      resolve(root, "postgres.log"),
      "-o",
      `-h 127.0.0.1 -p 55432 -k '${root}'`,
      "-w",
      "start",
    ],
    { stdio: "pipe" },
  );
const admin = new pg.Pool({
  host: root,
  port: 55432,
  user: "vizha_local_admin",
  database: "postgres",
});
try {
  const present = await admin.query(
    "SELECT 1 FROM pg_database WHERE datname='vizha_staging'",
  );
  if (present.rowCount) {
    console.log(
      "Local Staging database already exists; credentials were preserved.",
    );
  } else {
    if (process.env.STAGING_DATABASE_URL)
      throw Error(
        "A Staging database is already configured; refusing to replace its credentials.",
      );
    const appPassword = randomBytes(32).toString("hex");
    const migrationPassword = randomBytes(32).toString("hex");
    await admin.query(
      `CREATE ROLE vizha_staging_app LOGIN PASSWORD '${appPassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE`,
    );
    await admin.query(
      `CREATE ROLE vizha_staging_migrations LOGIN PASSWORD '${migrationPassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE`,
    );
    await admin.query(
      "CREATE DATABASE vizha_staging OWNER vizha_staging_migrations",
    );
    const path = resolve(".env.local");
    let current = "";
    try {
      current = await readFile(path, "utf8");
    } catch {}
    const settings = {
      APP_ENV: "staging",
      STAGING_APP_ORIGIN: "http://127.0.0.1:5173",
      STAGING_DATABASE_URL: `postgresql://vizha_staging_app:${appPassword}@127.0.0.1:55432/vizha_staging`,
      STAGING_DATABASE_DIRECT_URL: `postgresql://vizha_staging_migrations:${migrationPassword}@127.0.0.1:55432/vizha_staging`,
      STAGING_DATABASE_ID: randomUUID(),
      STAGING_AUTH_SECRET: randomBytes(48).toString("base64url"),
      STAGING_RESEND_API_KEY: process.env.RESEND_API_KEY || "",
      STAGING_EMAIL_FROM: "Vizha Invites <onboarding@resend.dev>",
      STAGING_EMAIL_ALLOWLIST: process.env.RESEND_TEST_EMAIL || "",
    };
    for (const [key, value] of Object.entries(settings))
      if (!new RegExp(`^${key}=.+$`, "m").test(current))
        current += `\n${key}=${JSON.stringify(value)}`;
    await writeFile(path, `${current}\n`, { mode: 0o600 });
    console.log(
      "Created isolated local Staging PostgreSQL, separate app/migration roles, and ignored credentials.",
    );
  }
} finally {
  await admin.end();
}
console.log("Next: npm run backend:migrate -- --initialize");
