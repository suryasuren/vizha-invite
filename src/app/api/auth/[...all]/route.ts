import { observed } from "@/server/observability-next";
import { handleAuth } from "@/server/auth/handler";
import { readyBackend } from "@/server/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = observed("auth.submit", (request: Request) =>
  handleAuth(request, readyBackend),
);
export const GET = observed("auth.read", (request: Request) =>
  handleAuth(request, readyBackend),
);
