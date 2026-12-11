import nextEnv from "@next/env";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
  transaction,
} from "../../src/server/database/pool";
import { recordFinancials } from "../../src/server/commerce/financials";
nextEnv.loadEnvConfig(process.cwd(), true);
const config = backendConfig();
if (config.environment !== "staging")
  throw Error(
    "This backfill is Staging-only; Production needs a separate reviewed release.",
  );
const pool = createPool(config);
try {
  await assertDatabaseIdentity(pool, config);
  let after = "00000000-0000-0000-0000-000000000000",
    inserted = 0;
  while (true) {
    const { rows } = await pool.query(
      "SELECT id FROM orders WHERE id>$1::uuid ORDER BY id LIMIT 100",
      [after],
    );
    if (!rows.length) break;
    for (const row of rows)
      inserted += await transaction(pool, (client) =>
        recordFinancials(client, row.id),
      );
    after = rows.at(-1).id;
  }
  const missing = (
    await pool.query(
      "SELECT count(*)::text AS count FROM order_items i LEFT JOIN order_item_financials f ON f.order_item_id=i.id WHERE f.order_item_id IS NULL",
    )
  ).rows[0].count;
  console.log(
    JSON.stringify({
      environment: config.environment,
      insertedFinancialLines: inserted,
      remainingUnallocatedLines: missing,
    }),
  );
} finally {
  await pool.end();
}
