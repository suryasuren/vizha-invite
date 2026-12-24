import { AdminFooter } from "@/features/admin/AdminFooter";
import { AdminTemplates } from "@/features/admin/AdminTemplates";
import { requireTemplateAdmin } from "./requireTemplateAdmin";

export const dynamic = "force-dynamic";
export default async function AdminPage() {
  const admin = await requireTemplateAdmin();
  return (
    <>
      <AdminTemplates email={admin.user.email} access={admin.access} />
      <AdminFooter owner={admin.access.owner} />
    </>
  );
}
