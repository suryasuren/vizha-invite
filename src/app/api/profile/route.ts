import { requireUser } from "@/server/auth/authorization";
import { saveProfile } from "@/server/auth/profile";
import { apiError, privateJSON, requireOrigin, readJSON } from "@/server/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const { user, pool, config } = await requireUser(request.headers);
    requireOrigin(request, config);
    return privateJSON({
      profile: await saveProfile(pool, user.id, await readJSON(request)),
    });
  } catch (error) {
    return apiError(error);
  }
}
