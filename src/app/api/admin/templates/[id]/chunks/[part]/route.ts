import { adminRoute } from "@/server/admin/route";
import { observed } from "@/server/observability-next";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const PUT = observed(
  "admin.put",
  (
    request: Request,
    context: { params: Promise<{ id: string; part?: string }> },
  ) => adminRoute("put", request, context),
);
export const GET = observed(
  "admin.read",
  (
    request: Request,
    context: { params: Promise<{ id: string; part?: string }> },
  ) => adminRoute("read", request, context),
);
