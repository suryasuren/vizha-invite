import nextEnv from "@next/env";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
if (
  config.environment === "production" &&
  !process.argv.includes("--production-release")
)
  throw Error(
    "Production migrations require an explicit release invocation on the Production host.",
  );
const pool = createPool(config, true);
const client = await pool.connect();
const applied: string[] = [];
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(889012349)");
  const exists = await client.query(
    "SELECT to_regclass('public.deployment_identity') AS name",
  );
  if (!exists.rows[0].name) {
    if (!process.argv.includes("--initialize"))
      throw Error(
        "Database is uninitialized; explicitly initialize a new isolated database.",
      );
    const existingTables = await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' LIMIT 1",
    );
    if (existingTables.rowCount)
      throw Error(
        "Refusing to initialize an existing public schema without an environment identity.",
      );
    await client.query(
      "CREATE TABLE deployment_identity (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), environment text NOT NULL CHECK(environment IN ('staging','production')), instance_id uuid NOT NULL UNIQUE)",
    );
    await client.query(
      "INSERT INTO deployment_identity(singleton,environment,instance_id) VALUES(true,$1,$2)",
      [config.environment, config.databaseId],
    );
  }
  const identity = await client.query(
    "SELECT environment,instance_id FROM deployment_identity WHERE singleton=true",
  );
  if (
    identity.rows[0]?.environment !== config.environment ||
    identity.rows[0]?.instance_id !== config.databaseId
  )
    throw Error(
      "Database environment identity mismatch; nothing was migrated.",
    );
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  for (const name of (await readdir("src/server/database/migrations"))
    .filter((n) => /^\d+_.*\.sql$/.test(n))
    .sort()) {
    const sql = await readFile(
      `src/server/database/migrations/${name}`,
      "utf8",
    );
    const checksum = createHash("sha256").update(sql).digest("hex");
    const old = await client.query(
      "SELECT checksum FROM schema_migrations WHERE name=$1",
      [name],
    );
    if (old.rowCount) {
      if (old.rows[0].checksum !== checksum)
        throw Error(`Migration ${name} changed after application.`);
      continue;
    }
    await client.query(sql);
    await client.query(
      "INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)",
      [name, checksum],
    );
    applied.push(name);
  }
  const role = config.databaseRole;
  const quoted = '"' + role.replaceAll('"', '""') + '"';
  const migrationRole = (await client.query("SELECT current_user AS name"))
    .rows[0].name;
  if (role === migrationRole)
    throw Error("Application and migration database roles must be separate.");
  const tables = [
    "users",
    "auth_sessions",
    "auth_accounts",
    "auth_verifications",
    "user_profiles",
    "request_limits",
    "carts",
    "cart_items",
    "orders",
    "order_items",
    "payments",
    "account_audit_events",
    "deployment_identity",
    "schema_migrations",
    "product_types",
    "product_categories",
    "products",
    "product_category_links",
    "product_variants",
    "order_item_financials",
    "product_template_revisions",
    "catalogue_asset_aliases",
    "delivery_jobs",
    "payment_webhook_inbox",
    "refund_reviews",
    "payment_refunds",
    "payment_disputes",
    "payment_notices",
    "settlement_days",
    "settlement_entries",
    "customer_photo_uploads",
    "admin_template_uploads",
    "admin_template_cleanup",
    "object_store",
    "admin_translation_jobs",
    "admin_template_events",
    "admin_members",
    "admin_video_drafts",
    "admin_video_publications",
    "admin_access_events",
  ];
  const privileges = await client.query(
    "SELECT has_schema_privilege($1,'public','USAGE') AS can_use, has_schema_privilege($1,'public','CREATE') AS can_create",
    [role],
  );
  if (!privileges.rows[0]?.can_use || privileges.rows[0]?.can_create)
    throw Error(
      "Application schema privileges are unsafe; fix bootstrap grants before migrating.",
    );
  const publicRoles = await client.query(
    "SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')",
  );
  await client.query(
    `REVOKE ALL ON public.release_schema FROM PUBLIC, ${quoted}`,
  );
  for (const row of publicRoles.rows)
    await client.query(
      `REVOKE ALL ON public.release_schema FROM "${row.rolname}"`,
    );
  await client.query(`GRANT SELECT ON public.release_schema TO ${quoted}`);
  for (const table of tables) {
    const name = `"${table}"`;
    await client.query(`REVOKE ALL ON ${name} FROM PUBLIC`);
    for (const row of publicRoles.rows)
      await client.query(`REVOKE ALL ON ${name} FROM "${row.rolname}"`);
    if (table === "schema_migrations") {
      await client.query(`REVOKE ALL ON ${name} FROM ${quoted}`);
      continue;
    }
    await client.query(
      `GRANT SELECT,INSERT,UPDATE,DELETE ON ${name} TO ${quoted}`,
    );
    const policy = await client.query(
      "SELECT (roles=ARRAY[$2]::name[] AND cmd='ALL' AND qual='true' AND with_check='true') AS expected FROM pg_policies WHERE schemaname='public' AND tablename=$1 AND policyname='backend_only'",
      [table, role],
    );
    const existing = policy.rows[0];
    if (existing) {
      if (!existing.expected)
        throw Error(
          `Unexpected backend policy on ${table}; review before migration.`,
        );
    } else {
      await client.query(
        `CREATE POLICY backend_only ON ${name} FOR ALL TO ${quoted} USING (true) WITH CHECK (true)`,
      );
    }
  }
  await client.query(
    `REVOKE INSERT,UPDATE,DELETE ON deployment_identity,product_types,product_categories,products,product_category_links,product_variants,product_template_revisions,catalogue_asset_aliases FROM ${quoted}; REVOKE UPDATE,DELETE ON order_items,order_item_financials,admin_template_events,admin_access_events FROM ${quoted}; REVOKE DELETE ON refund_reviews,payment_refunds,payment_disputes,payment_notices,settlement_entries,settlement_days FROM ${quoted}; REVOKE UPDATE ON refund_reviews FROM ${quoted}; GRANT UPDATE(decision,reviewer,decided_at) ON refund_reviews TO ${quoted}`,
  );
  await client.query(
    `REVOKE INSERT,DELETE,UPDATE ON admin_template_cleanup FROM ${quoted}; GRANT UPDATE(attempts,retry_at,cleaned_at) ON admin_template_cleanup TO ${quoted}; REVOKE ALL ON admin_template_codes FROM ${quoted}`,
  );
  for (const row of publicRoles.rows)
    await client.query(
      `REVOKE ALL ON admin_template_codes FROM "${row.rolname}"`,
    );
  for (const fn of [
    "finalize_admin_template(uuid,text)",
    "publish_admin_template(uuid,text)",
    "delete_admin_template(uuid,text)",
    "list_admin_template(uuid,text,boolean)",
    "public.sync_video_product(uuid)",
  ]) {
    await client.query(
      `REVOKE ALL ON FUNCTION ${fn} FROM PUBLIC; GRANT EXECUTE ON FUNCTION ${fn} TO ${quoted}`,
    );
    for (const row of publicRoles.rows)
      await client.query(`REVOKE ALL ON FUNCTION ${fn} FROM "${row.rolname}"`);
  }
  await client.query("COMMIT");
  for (const name of applied) console.log(`Applied ${name}`);
  console.log(
    `Migrations complete for ${config.environment}; environment identity verified.`,
  );
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
