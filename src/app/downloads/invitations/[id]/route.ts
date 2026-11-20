import { observed } from "@/server/observability-next";
import { readUserSession } from "@/server/auth/authorization";
import { requirePurchasedInvitation } from "@/server/delivery/download";
import {
  deliveryArchiveConfig,
  deliveryItemId,
} from "@/server/delivery/archive-config.js";
import {
  privateDeliveryStore,
  DeliveryArchiveUnavailableError,
} from "@/server/delivery/archive-store.js";
import { limitOperation } from "@/server/request-limits";
import { BackendError } from "@/server/environment";
import { apiError } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
export const GET = observed(
  "delivery.download",
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    let storage: ReturnType<typeof privateDeliveryStore> | undefined;
    try {
      const { id } = await context.params;
      if (!deliveryItemId(id) || new URL(request.url).search)
        throw new BackendError(
          "Invitation download is unavailable.",
          404,
          "NOT_FOUND",
        );
      const { user, profile, pool, config } = await readUserSession(
        request.headers,
      );
      if (!user || !profile) {
        const login = new URL("/login/", config.origin);
        login.searchParams.set("next", `/downloads/invitations/${id}/`);
        return new Response(null, {
          status: 303,
          headers: { ...privateHeaders, Location: login.href },
        });
      }
      await limitOperation(pool, config, "delivery:read", user.id);
      await requirePurchasedInvitation(pool, user.id, id);
      storage = privateDeliveryStore(
        deliveryArchiveConfig(config.environment, "reader"),
      );
      const location = await storage.download(id, request.signal);
      return new Response(null, {
        status: 303,
        headers: { ...privateHeaders, Location: location },
      });
    } catch (error) {
      const response = apiError(
        error instanceof DeliveryArchiveUnavailableError
          ? new BackendError(
              "This download is unavailable. Contact us through Help for assistance.",
              404,
              "NOT_FOUND",
            )
          : error,
      );
      for (const [name, value] of Object.entries(privateHeaders))
        response.headers.set(name, value);
      return response;
    } finally {
      storage?.close();
    }
  },
  { representation: "download" },
);
