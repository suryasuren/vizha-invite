import { readyBackend } from "@/server/runtime";
import { privateJSON } from "@/server/http";
export const runtime = "nodejs";
export async function GET() {
  try {
    await readyBackend();
    return privateJSON({ status: "ready" });
  } catch {
    return privateJSON({ status: "unavailable" }, 503);
  }
}
