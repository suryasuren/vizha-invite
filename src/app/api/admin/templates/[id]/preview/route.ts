import { adminRoute } from "@/server/admin/route";
import { observed } from "@/server/observability-next";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
export const GET = observed(
  "admin.preview",
  (request: Request, context: { params: Promise<{ id: string }> }) =>
    adminRoute("preview", request, context),
);
