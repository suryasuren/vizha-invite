import { changeRole } from "@/server/admin/roles";
import { observed } from "@/server/observability-next";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = observed("admin.roles.change", changeRole);
