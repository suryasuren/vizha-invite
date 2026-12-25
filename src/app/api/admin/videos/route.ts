import { observed } from "@/server/observability-next";
import { videoRoute } from "@/server/admin/videos";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed("admin.videos.list", (request: Request) =>
  videoRoute(request),
);
export const POST = observed("admin.videos.change", (request: Request) =>
  videoRoute(request),
);
