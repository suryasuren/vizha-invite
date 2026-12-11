import { backendConfig } from "../environment";
import { createPool, assertDatabaseIdentity } from "../database/pool";
import { assertDatabaseSchema } from "../database/schema";
import { photoStorage } from "../uploads/storage";
import { cleanupPhotos } from "../uploads/photos";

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
