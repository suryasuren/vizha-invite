import { backendConfig } from "../environment";
import { createPool, assertDatabaseIdentity } from "../database/pool";
import { assertDatabaseSchema } from "../database/schema";
import { templateStorage } from "../admin/storage";
import { cleanupTemplates } from "../admin/template-cleanup";

export default async function templateCleanup() {
  const config = backendConfig();
  const storage = templateStorage(config);
  const pool = createPool(config, false, 1);
  try {
    await assertDatabaseIdentity(pool, config);
    await assertDatabaseSchema(pool);
    await cleanupTemplates(pool, storage);
  } finally {
    storage.close();
    await pool.end();
  }
}
