import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/admin/authorization";
import { BackendError } from "@/server/environment";

export async function requireTemplateAdmin() {
  try {
    return await requireAdmin(await headers(), "read");
  } catch (error) {
    if (error instanceof BackendError && [401, 403].includes(error.status))
      redirect("/admin/login/");
    throw error;
  }
}
