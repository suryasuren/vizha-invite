import { searchOrders } from "@/server/admin/orders";
import { observed } from "@/server/observability-next";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = observed("admin.orders.search", searchOrders);
