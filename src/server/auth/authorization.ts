import { BackendError } from "../environment";
import { backend } from "../runtime";
import { assertDatabaseIdentity } from "../database/pool";
import { limitOperation, type requestPolicies } from "../request-limits";

type Runtime = ReturnType<typeof backend>;
import { isAPIError } from "better-auth/api";

export async function readUserSession(
  headers: Headers,
  {
    refresh = false,
    alongside,
  }: {
    refresh?: boolean;
    /** Independent work for the signed-in user, run with the profile read. */
    alongside?: (userId: string, runtime: Runtime) => Promise<unknown>;
  } = {},
) {
  const runtime = backend();
  const identity = assertDatabaseIdentity(runtime.pool, runtime.config);
  // A refreshing lookup may write the session, so it waits for the identity
  // check. A plain lookup only reads, so both run in one round trip; its
  // result is used only after the identity check has also succeeded.
  if (refresh) await identity;
  const lookup = runtime.auth.api
    .getSession({
      headers,
      query: { disableCookieCache: true, disableRefresh: !refresh },
      returnHeaders: true,
    })
    .catch((error: unknown) => {
      if (isAPIError(error) && error.statusCode === 401)
        return { response: null, headers: new Headers(error.headers) };
      throw error;
    });
  const [, { response: session, headers: sessionHeaders }] = await Promise.all([
    identity,
    lookup,
  ]);
  if (!session || !session.user.emailVerified)
    return { ...runtime, user: null, profile: null, sessionHeaders };
  const [{ rows }] = await Promise.all([
    runtime.pool.query(
      "SELECT name,mobile,state,whatsapp_mobile,onboarding_completed_at FROM user_profiles WHERE user_id=$1",
      [session.user.id],
    ),
    alongside?.(session.user.id, runtime),
  ]);
  const profile = rows[0] || null;
  return { ...runtime, user: session.user, profile, sessionHeaders };
}

/**
 * Signed-in user, optionally with a completed profile. When `limit` is given,
 * the per-user rate limit is consumed in the same round trip as the profile
 * read; its 429 is reported only after the sign-in and profile checks.
 */
export async function requireUser(
  headers: Headers,
  complete = false,
  limit?: keyof typeof requestPolicies,
) {
  let limited: Promise<void> | undefined;
  const runtime = await readUserSession(headers, {
    alongside: limit
      ? (userId, { pool, config }) => {
          limited = limitOperation(pool, config, limit, userId);
          limited.catch(() => {});
          return limited.then(
            () => {},
            () => {},
          );
        }
      : undefined,
  });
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
  await limited;
  return { ...runtime, user: runtime.user };
}
