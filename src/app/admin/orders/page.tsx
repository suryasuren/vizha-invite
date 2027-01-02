import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminFooter } from "@/features/admin/AdminFooter";
import { AdminSidebar } from "@/features/admin/AdminSidebar";
import { AdminOrders } from "@/features/admin/AdminOrders";
import { requireAdmin } from "@/server/admin/authorization";
import { BackendError } from "@/server/environment";

export const metadata = { title: "Orders — Vizha Invites" };
export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const { user, access } = await requireAdmin(await headers(), "owner").catch(
    (error) => {
      if (error instanceof BackendError && error.status === 401)
        redirect("/admin/login/");
      if (error instanceof BackendError && error.status === 403)
        redirect("/admin/");
      throw error;
    },
  );
  return (
    <>
      <div className="admin-workspace">
        <AdminSidebar email={user.email} access={access} />
        <AdminOrders />
      </div>
      <AdminFooter owner={access.owner} />
    </>
  );
}
