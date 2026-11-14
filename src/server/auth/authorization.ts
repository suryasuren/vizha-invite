import { BackendError } from "../environment";
import { readyBackend } from "../runtime";
export async function requireUser(headers: Headers, complete = false) {
  const runtime = await readyBackend();
  const session = await runtime.auth.api.getSession({
    headers,
    query: { disableCookieCache: true },
  });
  if (!session || !session.user.emailVerified)
    throw new BackendError(
      "Please sign in to continue.",
      401,
      "UNAUTHENTICATED",
    );
  const { rows } = await runtime.pool.query(
    "SELECT name,mobile,state,whatsapp_mobile,onboarding_completed_at FROM user_profiles WHERE user_id=$1",
    [session.user.id],
  );
  const profile = rows[0] || null;
  if (complete && !profile)
    throw new BackendError(
      "Complete your profile to continue.",
      403,
      "PROFILE_REQUIRED",
    );
  return { ...runtime, user: session.user, profile };
}
