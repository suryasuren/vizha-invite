import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { readyBackend } from "@/server/runtime";
import { assertDatabaseSchema } from "@/server/database/schema";
import { logClientIPProbe } from "@/server/client-ip-probe";
export const runtime = "nodejs";
export const GET = observed("health.read", async (request: Request) => {
  logClientIPProbe(request);
  try {
    const { pool } = await readyBackend();
    await assertDatabaseSchema(pool);
    return contractJSON("health", { status: "ready" });
  } catch {
    return contractJSON("health", { status: "unavailable" }, 503);
  }
});
