import { contractJSON, requestSchemas } from "../api/contracts.js";
import { reportFailure } from "../observability.js";
import { paymentConfig, PaymentError } from "./config.js";
import { paymentStore } from "./store.js";
import { razorpayClient } from "./razorpay.js";
import { paymentService } from "./service.js";
import {
  readRequestBody,
  RequestBodyError,
  decodeJSONBody,
} from "../request-body.js";

export async function readBody(request, limit) {
  try {
    return await readRequestBody(request, limit);
  } catch (error) {
    if (error instanceof RequestBodyError)
      throw new PaymentError(error.message, error.status);
    throw error;
  }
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
    const { backend, readyBackend } = await import("../runtime.ts");
    const { requireUser } = await import("../auth/authorization.ts");
    const { commerceHooks, checkoutRecoveryOrder } =
      await import("../commerce/orders.ts");
    const { checkoutProducts } = await import("../commerce/catalogue.ts");
    const runtime = action === "webhook" ? backend() : await readyBackend();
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
        query: { disableCookieCache: true, disableRefresh: true },
      });
      const pendingOrderId = session?.user.emailVerified
        ? await checkoutRecoveryOrder(runtime.pool, session.user.id)
        : null;
      return contractJSON("paymentConfig", {
        enabled: true,
        mode: "test",
        pendingOrderId,
      });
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
      const { authenticateWebhook } = await import("./webhook.js");
      const { enqueueWebhook } = await import("./inbox.ts");
      const event = authenticateWebhook(
        raw,
        request.headers.get("x-razorpay-signature"),
        request.headers.get("x-razorpay-event-id"),
        config.webhookSecrets,
      );
      return contractJSON(
        "webhook",
        await enqueueWebhook(runtime.pool, event, raw, runtime.config),
      );
    }
    sameOrigin(request);
    const { user, profile } = await requireUser(request.headers, true);
    const owner = `user:${runtime.config.environment}:${user.id}`;
    if (
      request.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase() !== "application/json"
    )
      throw new PaymentError("Expected JSON.", 415);
    const raw = await readBody(
      request,
      action === "orders" ? 4 * 1024 * 1024 : 16384,
    );
    let payload;
    try {
      payload = decodeJSONBody(raw);
    } catch {
      throw new PaymentError("Invalid request.");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      throw new PaymentError("Invalid request.");
    const schema = {
      orders: requestSchemas.paymentOrder,
      verify: requestSchemas.paymentVerify,
      status: requestSchemas.paymentStatus,
    }[action];
    if (!schema?.safeParse(payload).success)
      throw new PaymentError("Invalid request.");
    const { consumeRate, rateKey } = await import("../auth/rate-limit.ts");
    const rate = await consumeRate(
      runtime.pool,
      rateKey(runtime.config.secret, `payment:${owner}:${action}`),
      action === "orders" ? 3 : 1,
      1,
    );
    if (!rate.allowed)
      return contractJSON(
        "error",
        {
          error: "Please wait a moment before checking again.",
          code: "RATE_LIMITED",
        },
        429,
        { "Retry-After": String(rate.retryAfter) },
      );
    if (action === "orders") {
      const { checkoutCartItems } = await import("../commerce/cart.ts");
      payload.items = await checkoutCartItems(
        runtime.pool,
        user.id,
        payload.items,
      );
      payload.details = {
        ...payload.details,
        email: user.email,
        name: profile.name,
      };
      return contractJSON(
        "paymentOrder",
        await service.create(payload, owner, user.id),
      );
    }
    if (action === "verify")
      return contractJSON(
        "paymentStatus",
        await service.verify(payload, owner),
      );
    return contractJSON(
      "paymentStatus",
      await service.status(payload.orderId, owner),
    );
  } catch (error) {
    const { BackendError } = await import("../environment.ts");
    if (error instanceof BackendError)
      return contractJSON(
        "error",
        { error: error.message, code: error.code },
        error.status,
        error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {},
      );
    if (error instanceof PaymentError)
      return contractJSON(
        "error",
        { error: error.message, code: error.code },
        error.status,
      );
    const requestId = reportFailure(error);
    return contractJSON(
      "error",
      {
        code: "UNAVAILABLE",
        error:
          "Payment processing is temporarily unavailable. Your cart is saved. Check payment status before retrying.",
        requestId,
      },
      503,
    );
  }
}
