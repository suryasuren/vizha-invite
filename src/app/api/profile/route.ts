import { contractJSON } from "@/server/api/contracts";
import { observed } from "@/server/observability-next";
import { requireUser } from "@/server/auth/authorization";
import { saveProfile } from "@/server/auth/profile";
import { apiError, requireOrigin, readJSON } from "@/server/http";
import { limitOperation } from "@/server/request-limits";
export const runtime = "nodejs";
export const POST = observed("profile.write", async (request: Request) => {
  try {
    const { user, pool, config } = await requireUser(request.headers);
    requireOrigin(request, config);
    await limitOperation(pool, config, "profile:write", user.id);
    return contractJSON("profile", {
      profile: await saveProfile(
        pool,
        user.id,
        await readJSON(request, 370000),
      ),
    });
  } catch (error) {
    return apiError(error);
  }
});
