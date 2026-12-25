import nextEnv from "@next/env";
import { setTimeout as sleep } from "node:timers/promises";
import { backendConfig } from "../../src/server/environment";
import {
  assertDatabaseIdentity,
  createPool,
} from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { templateStorage } from "../../src/server/admin/storage";
import {
  prepareLive,
  prepareSample,
  processVideo,
} from "../../src/server/admin/video-worker";

nextEnv.loadEnvConfig(process.cwd(), true);
const mode = process.argv[2];
if (
  ![
    "--once",
    "--watch",
    "--check",
    "--prepare-live",
    "--prepare-sample",
  ].includes(mode)
)
  throw Error(
    "Choose --check, --once, --watch, --prepare-live <draft UUID> or --prepare-sample <publication UUID>.",
  );
const config = backendConfig();
const pool = createPool(config, false, 1);
const store = templateStorage(config, "video");
let stop = false;
process.once("SIGTERM", () => {
  stop = true;
});
process.once("SIGINT", () => {
  stop = true;
});
try {
  await assertDatabaseIdentity(pool, config);
  await assertDatabaseSchema(pool);
  console.log("Video draft worker connected to " + config.environment);
  if (mode === "--prepare-sample") {
    await prepareSample(pool, store, process.argv[3]);
    console.log("Public sample ready.");
  } else if (mode === "--prepare-live") {
    await prepareLive(pool, store, process.argv[3]);
    console.log("Live preview ready.");
  } else if (mode !== "--check") {
    do {
      try {
        if (!(await processVideo(pool, store)) && mode === "--watch")
          await sleep(10000);
      } catch (error) {
        if (mode === "--once") throw error;
        console.error("Video worker paused. Retrying in 30 seconds.");
        await sleep(30000);
      }
    } while (!stop && mode === "--watch");
  }
} finally {
  store.close();
  await pool.end();
}
