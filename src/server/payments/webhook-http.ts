import { backendConfig } from "../environment";
import { createPool } from "../database/pool";
import { contractJSON } from "../api/contracts.js";
import { readRequestBody } from "../request-body.js";
import { paymentConfig, PaymentError } from "./config.js";
import { paymentFailure } from "./failure.js";
import { authenticateWebhook } from "./webhook.js";
import { enqueueWebhook } from "./inbox";

let database:
  | {
      config: ReturnType<typeof backendConfig>;
      pool: ReturnType<typeof createPool>;
    }
  | undefined;
function webhookDatabase() {
  const config = backendConfig();
  const existing = database;
  if (
    existing &&
    (
      [
        "databaseURL",
        "databaseCA",
        "databaseId",
        "databaseRole",
        "environment",
      ] as const
    ).some((key) => existing.config[key] !== config[key])
  )
    throw Error("Webhook database configuration changed; restart the server.");
  return (database ||= { config, pool: createPool(config, false, 1) });
}

export async function handlePaymentWebhook(request: Request) {
  if (request.method !== "POST")
    return new Response(null, {
      status: request.method === "OPTIONS" ? 204 : 405,
      headers: {
        Allow: "POST, OPTIONS",
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  try {
    if (process.env.APP_ENV === "production")
      throw new PaymentError("Production checkout is not enabled yet.", 503);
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
    const raw = await readRequestBody(request, 1024 * 1024);
    const event = authenticateWebhook(
      raw,
      request.headers.get("x-razorpay-signature"),
      request.headers.get("x-razorpay-event-id"),
      config.webhookSecrets,
    );
    const runtime = webhookDatabase();
    return contractJSON(
      "webhook",
      await enqueueWebhook(runtime.pool, event, raw, runtime.config),
    );
  } catch (error) {
    return paymentFailure(error);
  }
}
