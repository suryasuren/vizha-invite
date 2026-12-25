import { AdminFooter } from "@/features/admin/AdminFooter";
import { AdminSidebar } from "@/features/admin/AdminSidebar";
import { VideoTemplates } from "@/features/admin/VideoTemplates";
import { requireTemplateAdmin } from "../requireTemplateAdmin";

export const metadata = { title: "Video Templates — Vizha Invites" };
export const dynamic = "force-dynamic";

export default async function VideoTemplatesPage() {
  const { user, access } = await requireTemplateAdmin();
  return (
    <>
      <div className="admin-workspace">
        <AdminSidebar email={user.email} access={access} />
        <VideoTemplates access={access} />
      </div>
      <AdminFooter owner={access.owner} />
    </>
  );
}
