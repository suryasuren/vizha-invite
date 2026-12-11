import { Pool, type PoolClient } from "pg";
import { BackendError, type BackendConfig } from "../environment";

export function createPool(
  config: BackendConfig,
  direct = false,
  max: number = config.poolMax,
) {
  if (!Number.isSafeInteger(max) || max < 1 || max > config.poolMax)
    throw new BackendError("Invalid database pool limit.");
  const url = new URL(direct ? config.directURL : config.databaseURL);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    (config.environment === "production" && local)
  )
    throw new BackendError("Invalid database configuration.");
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
    max,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 300000,
    keepAlive: true,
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
export const databaseIdentitySQL = `SELECT 1 FROM pg_roles r CROSS JOIN deployment_identity d
  WHERE r.rolname=current_user AND r.rolname=$1
    AND NOT r.rolsuper AND NOT r.rolbypassrls AND NOT r.rolcreatedb AND NOT r.rolcreaterole
    AND d.singleton=true AND d.environment=$2 AND d.instance_id=$3`;

export const databaseIdentityValues = (config: BackendConfig) => [
  config.databaseRole,
  config.environment,
  config.databaseId,
];

const identityChecks = new WeakMap<Pool, Map<string, Promise<void>>>();
const identityVerified = new WeakMap<Pool, Map<string, number>>();
const identityTTL = 5 * 60 * 1000;

export async function assertDatabaseIdentity(
  pool: Pool,
  config: BackendConfig,
) {
  const values = databaseIdentityValues(config);
  const key = JSON.stringify(values);
  const verifiedAt = identityVerified.get(pool)?.get(key);
  if (verifiedAt !== undefined && Date.now() - verifiedAt < identityTTL) return;
  let checks = identityChecks.get(pool);
  if (!checks) {
    checks = new Map();
    identityChecks.set(pool, checks);
  }
  const pending = checks.get(key);
  if (pending) return pending;
  const check = pool.query(databaseIdentitySQL, values).then((result) => {
    if (result.rowCount !== 1)
      throw new BackendError(
        "Database environment identity mismatch or unsafe application role.",
      );
    let verified = identityVerified.get(pool);
    if (!verified) identityVerified.set(pool, (verified = new Map()));
    verified.set(key, Date.now());
  });
  checks.set(key, check);
  try {
    await check;
  } finally {
    checks.delete(key);
    if (!checks.size) identityChecks.delete(pool);
  }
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
