import { AdminFooter } from "@/features/admin/AdminFooter";
import { AdminSidebar } from "@/features/admin/AdminSidebar";
import { requireTemplateAdmin } from "./requireTemplateAdmin";

export async function UpcomingTemplates({
  title,
  image,
}: {
  title: string;
  image: string;
}) {
  const { user, access } = await requireTemplateAdmin();
  return (
    <>
      <div className="admin-workspace">
        <AdminSidebar email={user.email} access={access} />
        <main className="admin-canvas">
          <header className="admin-page-header">
            <h1>{title}</h1>
          </header>
          <div className="admin-empty admin-upcoming">
            <img src={image} alt="" width={240} height={160} />
            <h2>Coming soon</h2>
          </div>
        </main>
      </div>
      <AdminFooter owner={access.owner} />
    </>
  );
}
