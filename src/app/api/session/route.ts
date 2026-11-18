import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability";
import { requireUser } from "@/server/auth/authorization";
import { BackendError } from "@/server/environment";
import { apiError } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = observed("session.read", async (request: Request) => {
  try {
    const { user, profile, config } = await requireUser(request.headers);
    return contractJSON("session", {
      user: {
        id: user.id,
        email: user.email,
        name: profile?.name || user.name,
      },
      profile,
      needsOnboarding: !profile,
      environment: config.environment,
    });
  } catch (error) {
    if (error instanceof BackendError && error.status === 401)
      return contractJSON("session", { user: null });
    return apiError(error);
  }
});
