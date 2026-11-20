import { observed } from "@/server/observability-next";
import { photoRoute } from "@/server/uploads/route";
export const runtime = "nodejs";
export const GET = observed("photos.list", (request: Request) =>
  photoRoute("list", request),
);
export const POST = observed("photos.start", (request: Request) =>
  photoRoute("start", request),
);
