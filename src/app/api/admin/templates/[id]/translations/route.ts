import { adminRoute } from "@/server/admin/route";
import { observed } from "@/server/observability-next";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export const GET = observed(
  "admin.translations",
  (request: Request, context: Context) =>
    adminRoute("translations", request, context),
);
export const POST = observed(
  "admin.translate",
  (request: Request, context: Context) =>
    adminRoute("translate", request, context),
);
export const PUT = observed(
  "admin.translation",
  (request: Request, context: Context) =>
    adminRoute("translation", request, context),
);
