import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminFooter } from "@/features/admin/AdminFooter";
import { AdminSidebar } from "@/features/admin/AdminSidebar";
import { RoleManagement } from "@/features/admin/RoleManagement";
import { requireAdmin, ownerEmails } from "@/server/admin/authorization";
import { listMembers } from "@/server/admin/roles";
import { BackendError } from "@/server/environment";
import { limitOperation } from "@/server/request-limits";

export const metadata = { title: "Role Management — Vizha Invites" };
export const dynamic = "force-dynamic";

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const h = await headers();
  const { pool, config, user, access } = await requireAdmin(h).catch(
    (error) => {
      if (error instanceof BackendError && error.status === 401)
        redirect("/admin/login/");
      if (error instanceof BackendError && error.status === 403)
        redirect("/admin/");
      throw error;
    },
  );
  const owners = ownerEmails(config.environment);
  const raw = (await searchParams).page;
  const page =
    typeof raw === "string" && /^[1-9]\d{0,4}$/.test(raw) ? Number(raw) : 1;
  const team = await (async () => {
    try {
      await limitOperation(pool, config, "admin:read", user.id);
      return await listMembers(pool, owners, page);
    } catch {
      return null;
    }
  })();
  const local = config.local;
  const staging = config.environment === "staging";
  const testSender = staging && /@resend\.dev\b/i.test(config.emailFrom);

  return (
    <>
      <div className="admin-workspace">
        <AdminSidebar email={user.email} access={access} />
        {team ? (
          <RoleManagement
            owners={owners}
            email={user.email}
            page={page}
            {...team}
            local={local}
            staging={staging}
            testSender={testSender}
          />
        ) : (
          <main className="admin-canvas">
            <h1>Role Management</h1>
            <p className="admin-error" role="alert">
              We couldn’t load team access.{" "}
              <a href="/admin/roles/">Try again</a>
            </p>
          </main>
        )}
      </div>
      <AdminFooter owner={access.owner} />
    </>
  );
}
