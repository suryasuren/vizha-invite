import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { photoStorage } from "../../src/server/uploads/storage";
import { cleanupPhotos } from "../../src/server/uploads/photos";

export default async function photoCleanup() {
  if (process.env.APP_ENV !== "staging" || !process.env.PHOTO_R2_ACCESS_KEY_ID)
    return;
  const environment = backendConfig();
  if (environment.local) throw Error("Hosted staging required");
  const pool = createPool(environment, false, 1);
  const storage = photoStorage();
  try {
    await assertDatabaseIdentity(pool, environment);
    await assertDatabaseSchema(pool);
    console.log(
      JSON.stringify({
        event: "photos.cleanup",
        removed: await cleanupPhotos(pool, storage),
      }),
    );
  } catch {
    throw Error(
      "Private photo cleanup unavailable; pending records retained for retry.",
    );
  } finally {
    storage.close();
    await pool.end();
  }
}
export const config = { schedule: "*/15 * * * *" };
