import { handleAuth } from "@/server/auth/handler";
import { readyBackend } from "@/server/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = (request: Request) => handleAuth(request, readyBackend);
export const GET = (request: Request) => handleAuth(request, readyBackend);
