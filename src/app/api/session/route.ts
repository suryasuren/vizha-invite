import { requireUser } from "@/server/auth/authorization";
import { BackendError } from "@/server/environment";
import { apiError, privateJSON } from "@/server/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const { user, profile, config } = await requireUser(request.headers);
    return privateJSON({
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
      return privateJSON({ user: null });
    return apiError(error);
  }
}
