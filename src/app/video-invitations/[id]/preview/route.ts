import { observed } from "@/server/observability-next";
import { readyBackend } from "@/server/runtime";
import { apiError } from "@/server/http";
import { limitOperation, trustedClientAddress } from "@/server/request-limits";
import { templateStorage } from "@/server/admin/storage";
import { publicVideoSample } from "@/server/commerce/video-catalogue";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed(
  "catalogue.video.preview",
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    try {
      const { pool, config } = await readyBackend();
      await limitOperation(
        pool,
        config,
        "catalogue:read",
        trustedClientAddress(request, config.local),
      );
      const { id } = await context.params;
      return await publicVideoSample(
        pool,
        templateStorage(config, "video"),
        id,
        request,
      );
    } catch (error) {
      return apiError(error);
    }
  },
);
