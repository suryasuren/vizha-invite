import { adminRoute } from "@/server/admin/route";
import { observed } from "@/server/observability-next";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed("admin.list", (request: Request) =>
  adminRoute("list", request),
);
export const POST = observed("admin.start", (request: Request) =>
  adminRoute("start", request),
);
