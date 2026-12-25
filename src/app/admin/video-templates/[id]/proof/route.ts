import { observed } from "@/server/observability-next";
import { videoRoute } from "@/server/admin/videos";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed(
  "admin.videos.proof",
  async (request: Request, context: { params: Promise<{ id: string }> }) =>
    videoRoute(request, (await context.params).id, true),
);
