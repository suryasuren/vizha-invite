import type { Pool } from "pg";
import type { TemplateRights } from "../../features/admin/access";

export function ownerEmails(environment: string) {
  return [
    ...new Set(
      (process.env[`${environment.toUpperCase()}_ADMIN_EMAILS`] || "")
        .split(",")
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

// Only configured owners can administer the workspace or handle private sources.
export function isAdmin(email: string, environment: string) {
  return ownerEmails(environment).includes(email.toLowerCase());
}

// A member can receive admin sign-in mail only while a workspace owner
// is configured. This query alone never authorizes a protected operation.
export async function memberRights(
  pool: Pool,
  environment: string,
  email: string,
) {
  if (!ownerEmails(environment).length) return null;
  const { rows } = await pool.query<TemplateRights>(
    "SELECT upload,review,publish FROM admin_members WHERE email=$1",
    [email.toLowerCase()],
  );
  return rows[0] ?? null;
}
