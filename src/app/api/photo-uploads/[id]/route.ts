import { observed } from "@/server/observability-next";
import { photoRoute, type PhotoContext } from "@/server/uploads/route";
export const runtime = "nodejs";
export const GET = observed(
  "photos.status",
  (request: Request, context: PhotoContext) =>
    photoRoute("status", request, context),
);
export const PATCH = observed(
  "photos.label",
  (request: Request, context: PhotoContext) =>
    photoRoute("label", request, context),
);
export const DELETE = observed(
  "photos.remove",
  (request: Request, context: PhotoContext) =>
    photoRoute("remove", request, context),
);
