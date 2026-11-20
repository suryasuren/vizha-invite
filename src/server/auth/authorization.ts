import { BackendError } from "../environment";
import { readyBackend } from "../runtime";
import { isAPIError } from "better-auth/api";

export async function readUserSession(
  headers: Headers,
  { refresh = false }: { refresh?: boolean } = {},
) {
  const runtime = await readyBackend();
  const { response: session, headers: sessionHeaders } = await runtime.auth.api
    .getSession({
      headers,
      query: { disableCookieCache: true, disableRefresh: !refresh },
      returnHeaders: true,
    })
    .catch((error: unknown) => {
      // Revocation may win a race with renewal after the initial session read.
      if (isAPIError(error) && error.statusCode === 401)
        return { response: null, headers: new Headers(error.headers) };
      throw error;
    });
  if (!session || !session.user.emailVerified)
    return { ...runtime, user: null, profile: null, sessionHeaders };
  const { rows } = await runtime.pool.query(
    "SELECT name,mobile,state,whatsapp_mobile,onboarding_completed_at FROM user_profiles WHERE user_id=$1",
    [session.user.id],
  );
  const profile = rows[0] || null;
  return { ...runtime, user: session.user, profile, sessionHeaders };
}

export async function requireUser(headers: Headers, complete = false) {
  // Server-rendered pages cannot forward auth cookies. Only /api/session renews.
  const runtime = await readUserSession(headers);
  if (!runtime.user)
    throw new BackendError(
      "Please sign in to continue.",
      401,
      "UNAUTHENTICATED",
    );
  if (complete && !runtime.profile)
    throw new BackendError(
      "Complete your profile to continue.",
      403,
      "PROFILE_REQUIRED",
    );
  return { ...runtime, user: runtime.user };
}
