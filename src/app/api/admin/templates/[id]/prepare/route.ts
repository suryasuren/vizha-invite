import { adminRoute } from "@/server/admin/route";
import { observed } from "@/server/observability-next";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const POST = observed(
  "admin.prepare",
  (request: Request, context: { params: Promise<{ id: string }> }) =>
    adminRoute("prepare", request, context),
);
