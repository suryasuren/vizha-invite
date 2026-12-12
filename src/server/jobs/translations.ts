import { backendConfig } from "../environment";
import { createPool, assertDatabaseIdentity } from "../database/pool";
import { assertDatabaseSchema } from "../database/schema";
import { runTranslationJobs } from "../admin/translation-jobs";

/**
 * Sweeps the translation queue: jobs left queued (a retry whose wait has
 * passed) or running on a server that stopped are worked here.
 */
export default async function translationJobs() {
  const environment = backendConfig();
  const pool = createPool(environment, false, 2);
  try {
    await assertDatabaseIdentity(pool, environment);
    await assertDatabaseSchema(pool);
    await runTranslationJobs(pool);
  } finally {
    await pool.end();
  }
}
