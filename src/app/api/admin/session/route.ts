import { adminRoute } from "@/server/admin/route";
import { observed } from "@/server/observability-next";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed("admin.session", (request: Request) =>
  adminRoute("session", request),
);
