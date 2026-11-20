import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { readUserSession } from "@/server/auth/authorization";
import { apiError } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed("session.read", async (request: Request) => {
  try {
    const { user, profile, config, sessionHeaders } = await readUserSession(
      request.headers,
      { refresh: true },
    );
    if (!user)
      return contractJSON("session", { user: null }, 200, sessionHeaders);
    return contractJSON(
      "session",
      {
        user: {
          id: user.id,
          email: user.email,
          name: profile?.name || user.name,
        },
        profile,
        needsOnboarding: !profile,
        environment: config.environment,
      },
      200,
      sessionHeaders,
    );
  } catch (error) {
    return apiError(error);
  }
});
