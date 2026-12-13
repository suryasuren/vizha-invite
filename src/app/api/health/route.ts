import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { readyBackend } from "@/server/runtime";
import { assertDatabaseSchema } from "@/server/database/schema";
import { logDatabaseLatency } from "@/server/database-latency-probe";
export const runtime = "nodejs";
export const GET = observed("health.read", async () => {
  try {
    const { pool } = await readyBackend();
    await assertDatabaseSchema(pool);
    logDatabaseLatency(pool);
    return contractJSON("health", { status: "ready" });
  } catch {
    return contractJSON("health", { status: "unavailable" }, 503);
  }
});
