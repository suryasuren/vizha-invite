import { requireUser } from "../auth/authorization";
import { BackendError } from "../environment";

/** Explicit operator-managed access; storefront accounts cannot grant roles. */
export function isAdmin(email: string, environment: string) {
  return (process.env[`${environment.toUpperCase()}_ADMIN_EMAILS`] || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

export async function requireAdmin(headers: Headers) {
  const context = await requireUser(headers);
  if (!isAdmin(context.user.email, context.config.environment))
    throw new BackendError(
      "This account does not have admin access.",
      403,
      "ADMIN_REQUIRED",
    );
  return context;
}
