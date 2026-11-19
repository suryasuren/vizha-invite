import { observed } from "@/server/observability-next";
import { photoRoute, type PhotoContext } from "@/server/uploads/route";
export const runtime = "nodejs";
export const POST = observed(
  "photos.complete",
  (request: Request, context: PhotoContext) =>
    photoRoute("complete", request, context),
);
