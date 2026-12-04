import { adminRoute } from "@/server/admin/route";
import { observed } from "@/server/observability-next";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = observed(
  "admin.complete",
  (
    request: Request,
    context: { params: Promise<{ id: string; part?: string }> },
  ) => adminRoute("complete", request, context),
);
