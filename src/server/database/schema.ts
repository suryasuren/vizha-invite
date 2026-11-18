import type { Pool, PoolClient } from "pg";
import { BackendError } from "../environment";
import manifest from "./schema-manifest.json";

/** Older releases accept additional forward migrations, never missing or edited ones. */
export async function assertDatabaseSchema(db: Pool | PoolClient) {
  const expected = Object.entries(manifest);
  const { rows } = await db.query<{ name: string; checksum: string }>(
    "SELECT name,checksum FROM public.release_schema WHERE name=ANY($1::text[])",
    [expected.map(([name]) => name)],
  );
  const applied = new Map(rows.map((row) => [row.name, row.checksum]));
  if (
    rows.length !== expected.length ||
    expected.some(([name, checksum]) => applied.get(name) !== checksum)
  )
    throw new BackendError(
      "The database schema does not match this release.",
      503,
      "SCHEMA_MISMATCH",
    );
}
