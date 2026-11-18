import { Pool, type PoolClient } from "pg";
import { BackendError, type BackendConfig } from "../environment";

export function createPool(config: BackendConfig, direct = false) {
  const url = new URL(direct ? config.directURL : config.databaseURL);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    (config.environment === "production" && local)
  )
    throw new BackendError("Invalid database configuration.");
  // Never let a connection-string parameter silently disable certificate validation.
  for (const key of ["sslmode", "sslcert", "sslkey", "sslrootcert"])
    url.searchParams.delete(key);
  const pool = new Pool({
    connectionString: url.toString(),
    ssl: local
      ? false
      : {
          rejectUnauthorized: true,
          ...(config.databaseCA ? { ca: config.databaseCA } : {}),
        },
    max: config.poolMax,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 15000,
    statement_timeout: 15000,
    idle_in_transaction_session_timeout: 15000,
    application_name: `vizha-${config.environment}`,
    allowExitOnIdle: true,
  });
  pool.on("error", () =>
    console.error("Database connection unavailable", {
      environment: config.environment,
    }),
  );
  return pool;
}
export async function assertDatabaseIdentity(
  pool: Pool,
  config: BackendConfig,
) {
  const role = await pool.query(
    "SELECT current_user AS name, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname=current_user",
  );
  if (
    role.rows[0]?.name !== config.databaseRole ||
    role.rows[0]?.rolsuper ||
    role.rows[0]?.rolbypassrls ||
    role.rows[0]?.rolcreatedb ||
    role.rows[0]?.rolcreaterole
  )
    throw new BackendError("Unsafe application database role.");
  const { rows } = await pool.query(
    "SELECT environment, instance_id FROM deployment_identity WHERE singleton = true",
  );
  if (
    rows.length !== 1 ||
    rows[0].environment !== config.environment ||
    rows[0].instance_id !== config.databaseId
  )
    throw new BackendError("Database environment identity mismatch.");
}
export async function transaction<T>(
  pool: Pool,
  action: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    const result = await action(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}
