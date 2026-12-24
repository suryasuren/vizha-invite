import type { Pool } from "pg";
import type { z } from "zod";
import { adminRequestSchemas } from "./contracts.js";
import { requireAdmin, isAdmin } from "./authorization";
import { transaction } from "../database/pool";
import { BackendError, type BackendConfig } from "../environment";
import { apiError, readJSON, requireOrigin } from "../http";
import { contractJSON } from "../api/contracts.js";
import { limitOperation } from "../request-limits";
import { sendAccountEmail } from "../auth/email";
import type { Member } from "../../features/admin/access";

type Change = z.infer<typeof adminRequestSchemas.adminRoleChange>;
const pageSize = 25;
export async function listMembers(pool: Pool, owners: string[], page: number) {
  const { rows } = await pool.query<Member>(
    `SELECT email,upload,review,publish,version FROM admin_members
     WHERE email <> ALL($1::text[]) ORDER BY invited_at DESC,email LIMIT $2 OFFSET $3`,
    [owners, pageSize + 1, (page - 1) * pageSize],
  );
  return { members: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

async function applyChange(pool: Pool, actor: string, change: Change) {
  const { action } = change;
  const email = change.email.toLowerCase();
  return transaction(pool, async (db) => {
    const columns = "email,upload,review,publish,version";
    const result =
      action === "invite"
        ? await db.query<Member>(
            `INSERT INTO admin_members(email,upload,review,publish) VALUES($1,$2,$3,$4)
         ON CONFLICT DO NOTHING RETURNING ${columns}`,
            [
              email,
              change.rights.upload,
              change.rights.review,
              change.rights.publish,
            ],
          )
        : action === "update"
          ? await db.query<Member>(
              `UPDATE admin_members SET upload=$3,review=$4,publish=$5,version=gen_random_uuid()
         WHERE email=$1 AND version=$2 RETURNING ${columns}`,
              [
                email,
                change.version,
                change.rights.upload,
                change.rights.review,
                change.rights.publish,
              ],
            )
          : await db.query<Member>(
              action === "revoke"
                ? `DELETE FROM admin_members WHERE email=$1 AND version=$2 RETURNING ${columns}`
                : `SELECT ${columns} FROM admin_members WHERE email=$1 AND version=$2 FOR UPDATE`,
              [email, change.version],
            );
    const member = result.rows[0];
    if (!member)
      throw new BackendError(
        action === "invite"
          ? "This email already has access. Edit the existing role instead."
          : "This role has changed. Refresh the page and try again.",
        409,
      );
    const event = await db.query<{ id: string }>(
      `INSERT INTO admin_access_events(actor,email,action,upload,review,publish)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
      [actor, email, action, member.upload, member.review, member.publish],
    );
    return { email, id: event.rows[0].id };
  });
}

// The email contains no bearer credential. The recipient must still verify their address.
export async function sendAdminInvitation(
  config: BackendConfig,
  email: string,
  id: string,
  request: typeof fetch = fetch,
) {
  if (
    config.environment === "staging" &&
    /@resend\.dev\b/i.test(config.emailFrom)
  )
    return "restricted";
  if (config.local) return "local";
  if (!config.emailKey || !config.emailFrom) return "unavailable";
  try {
    await sendAccountEmail(
      config,
      email,
      `admin-invite-${config.environment}-${id}`,
      {
        subject: "You’re invited to Vizha Invites Admin",
        text: `You have access to the Vizha Invites template library. Open ${config.origin}/admin/login/ and enter this email address to receive a one-time code. Your available actions depend on your assigned permissions. If you weren’t expecting this invitation, you can ignore this email.`,
      },
      "The invitation could not be sent.",
      request,
    );
    return "sent";
  } catch {
    // Never replay a committed grant or imply that mail was delivered.
    return "unavailable";
  }
}

export async function changeRole(request: Request) {
  try {
    const { pool, user, config } = await requireAdmin(request.headers);
    requireOrigin(request, config);
    await limitOperation(pool, config, "admin:roles", user.id);
    const parsed = adminRequestSchemas.adminRoleChange.safeParse(
      await readJSON(request),
    );
    if (!parsed.success)
      throw new BackendError("Check the email address and permissions.", 400);
    const change = parsed.data;
    if (isAdmin(change.email, config.environment))
      throw new BackendError(
        "Owner access cannot be changed here.",
        403,
        "ADMIN_REQUIRED",
      );
    const { email, id } = await applyChange(pool, user.id, change);
    const delivery =
      change.action === "invite" || change.action === "resend"
        ? await sendAdminInvitation(config, email, id)
        : "none";
    return contractJSON("adminRoleChange", { delivery });
  } catch (error) {
    return apiError(error);
  }
}
