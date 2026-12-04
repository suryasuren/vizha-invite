import { adminRoute } from "@/server/admin/route";
import { observed } from "@/server/observability-next";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const DELETE = observed(
  "admin.discard",
  (
    request: Request,
    context: { params: Promise<{ id: string; part?: string }> },
  ) => adminRoute("discard", request, context),
);
