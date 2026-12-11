import { backendConfig } from "../environment";
import { createPool, assertDatabaseIdentity } from "../database/pool";
import { assertDatabaseSchema } from "../database/schema";
import { commerceHooks } from "../commerce/orders";
import { paymentConfig } from "../payments/config.js";
import { paymentStore } from "../payments/store.js";
import { razorpayClient } from "../payments/razorpay.js";
import { paymentService } from "../payments/service.js";
import { processWebhookBatch, webhookInboxStatus } from "../payments/inbox";

export default async function paymentWebhooks() {
  if (process.env.APP_ENV !== "staging" || process.env.RAZORPAY_MODE !== "test")
    return;
  const environment = backendConfig();
  const payments = paymentConfig();
  if (environment.local || payments.storage === "local")
    throw Error("Hosted staging storage required.");
  const pool = createPool(environment);
  try {
    await assertDatabaseIdentity(pool, environment);
    await assertDatabaseSchema(pool);
    const signal = AbortSignal.timeout(24000);
    const service = paymentService({
      config: payments,
      store: paymentStore(payments, undefined, { signal }),
      api: razorpayClient(payments, fetch, { signal }),
      ...commerceHooks(pool),
    });
    const result = await processWebhookBatch(
      pool,
      (event) => service.processWebhook(event),
      signal,
    );
    const queue = await webhookInboxStatus(pool);
    console.log(
      JSON.stringify({ event: "payment.webhook.worker", ...result, queue }),
    );
  } catch {
    console.error(
      JSON.stringify({
        event: "payment.webhook.worker",
        failure: "UNAVAILABLE",
      }),
    );
    throw Error("Payment webhook worker unavailable.");
  } finally {
    await pool.end();
  }
}
