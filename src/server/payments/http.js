import { paymentConfig, PaymentError } from "./config.js";
import { paymentStore } from "./store.js";
import { razorpayClient } from "./razorpay.js";
import { paymentService, digest } from "./service.js";

export const json = (body, status = 200, headers = {}) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
export async function readBody(request, limit) {
  if (Number(request.headers.get("content-length")) > limit)
    throw new PaymentError("Checkout data is too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new PaymentError("Missing request body.");
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new PaymentError("Checkout data is too large.", 413);
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}
export function sameOrigin(request) {
  const target = new URL(request.url);
  let origin;
  try {
    origin = new URL(request.headers.get("origin"));
  } catch {
    throw new PaymentError("Please open checkout from this website.", 403);
  }
  // Next can normalize 127.0.0.1 to localhost internally. The browser's Host
  // header preserves the actual authority; never trust arbitrary forwarded hosts.
  const matchesHost =
    origin.host === request.headers.get("host") &&
    origin.protocol === target.protocol;
  if (
    (origin.origin !== target.origin && !matchesHost) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    throw new PaymentError("Please open checkout from this website.", 403);
}
export async function handlePayment(request, action) {
  try {
    if (process.env.APP_ENV === "production")
      throw new PaymentError("Production checkout is not enabled yet.", 503);
    const { readyBackend } = await import("../runtime.ts");
    const { requireUser } = await import("../auth/authorization.ts");
    const { commerceHooks, checkoutRecoveryOrder } =
      await import("../commerce/orders.ts");
    const { checkoutProducts } = await import("../commerce/catalogue.ts");
    const runtime = await readyBackend();
    const config = paymentConfig();
    if (
      config.storage === "local" &&
      !["127.0.0.1", "localhost", "[::1]"].includes(
        new URL(request.url).hostname,
      )
    )
      throw new PaymentError(
        "Hosted payments require persistent payment storage.",
        503,
      );
    if (action === "config") {
      if (request.headers.get("sec-fetch-site") === "cross-site")
        throw new PaymentError("Invalid origin.", 403);
      const session = await runtime.auth.api.getSession({
        headers: request.headers,
        query: { disableCookieCache: true },
      });
      const pendingOrderId = session?.user.emailVerified
        ? await checkoutRecoveryOrder(runtime.pool, session.user.id)
        : null;
      return json({ enabled: true, mode: "test", pendingOrderId });
    }
    const store = paymentStore(config);
    const service = paymentService({
      config,
      store,
      api: razorpayClient(config),
      ...commerceHooks(runtime.pool),
      loadProducts: async (payload) => {
        if (!Array.isArray(payload?.items) || payload.items.length > 5)
          throw new PaymentError(
            "Choose between one and five invitations for checkout.",
          );
        const ids = payload.items.map((item) => item?.design);
        if (ids.some((id) => !Number.isSafeInteger(id) || id < 1))
          throw new PaymentError("Invalid invitation selection.");
        return checkoutProducts(runtime.pool, ids);
      },
    });
    if (action === "webhook") {
      const raw = await readBody(request, 1024 * 1024);
      return json(
        await service.webhook(
          raw,
          request.headers.get("x-razorpay-signature"),
          request.headers.get("x-razorpay-event-id"),
        ),
      );
    }
    sameOrigin(request);
    const { user, profile } = await requireUser(request.headers, true);
    const owner = `user:${runtime.config.environment}:${user.id}`;
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      throw new PaymentError("Expected JSON.", 415);
    const raw = await readBody(
      request,
      action === "orders" ? 4 * 1024 * 1024 : 16384,
    );
    let payload;
    try {
      payload = JSON.parse(raw.toString("utf8"));
    } catch {
      throw new PaymentError("Invalid request.");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      throw new PaymentError("Invalid request.");
    // Shared, atomic throttle across instances. No customer IP is stored.
    const bucket = Math.floor(Date.now() / (action === "orders" ? 3000 : 1000));
    if (
      !(await store.insert(`rate-${digest(owner)}-${action}-${bucket}`, {
        at: Date.now(),
      }))
    )
      return json(
        { error: "Please wait a moment before checking again." },
        429,
        { "Retry-After": "3" },
      );
    if (action === "orders") {
      payload.details = {
        ...payload.details,
        email: user.email,
        name: profile.name,
      };
      return json(await service.create(payload, owner, user.id));
    }
    if (action === "verify") return json(await service.verify(payload, owner));
    return json(await service.status(payload.orderId, owner));
  } catch (error) {
    if (error?.code === "UNAUTHENTICATED" || error?.code === "PROFILE_REQUIRED")
      return json({ error: error.message, code: error.code }, error.status);
    if (error instanceof PaymentError)
      return json({ error: error.message }, error.status);
    console.error("Payment request failed", { action });
    return json(
      {
        error:
          "Payment processing is temporarily unavailable. Your cart is saved. Check payment status before retrying.",
      },
      503,
    );
  }
}
