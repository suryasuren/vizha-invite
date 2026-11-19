import { observed } from "@/server/observability-next";
import { photoRoute, type PhotoContext } from "@/server/uploads/route";
export const runtime = "nodejs";
export const GET = observed(
  "photos.chunk.read",
  (request: Request, context: PhotoContext) =>
    photoRoute("read", request, context),
);
export const PUT = observed(
  "photos.chunk.write",
  (request: Request, context: PhotoContext) =>
    photoRoute("put", request, context),
);
