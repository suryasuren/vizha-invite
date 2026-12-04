import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/admin/authorization";
import { BackendError } from "@/server/environment";
import { AdminTemplates } from "@/features/admin/AdminTemplates";
export const dynamic = "force-dynamic";
export default async function AdminPage() {
  let email = "";
  try {
    email = (await requireAdmin(await headers())).user.email;
  } catch (error) {
    if (error instanceof BackendError && [401, 403].includes(error.status))
      redirect("/admin/login/");
    throw error;
  }
  return <AdminTemplates email={email} />;
}
