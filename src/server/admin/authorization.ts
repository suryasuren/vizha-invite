import { requireUser } from "../auth/authorization";
import { BackendError } from "../environment";
import type { AdminAccess } from "../../features/admin/access";

import { isAdmin, memberRights } from "./membership";
export { isAdmin, ownerEmails } from "./membership";

type Capability = keyof AdminAccess | "read" | "preview";

export async function requireAdmin(
  headers: Headers,
  capability: Capability = "owner",
) {
  const context = await requireUser(headers);
  const email = context.user.email.toLowerCase();
  if (isAdmin(email, context.config.environment)) {
    return {
      ...context,
      access: { owner: true, upload: true, review: true, publish: true },
    };
  }
  // No cached claims. The next request must see changes even with a live OTP session.
  if (capability !== "owner") {
    const member = await memberRights(
      context.pool,
      context.config.environment,
      email,
    );
    if (
      member &&
      (capability === "read" ||
        (capability === "preview"
          ? member.review || member.publish
          : member[capability]))
    ) {
      return { ...context, access: { owner: false, ...member } };
    }
  }
  throw new BackendError(
    "This account does not have access to that admin action.",
    403,
    "ADMIN_REQUIRED",
  );
}
