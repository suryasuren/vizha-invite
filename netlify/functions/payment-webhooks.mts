import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { commerceHooks } from "../../src/server/commerce/orders";
import { paymentConfig } from "../../src/server/payments/config.js";
import { paymentStore } from "../../src/server/payments/store.js";
import { razorpayClient } from "../../src/server/payments/razorpay.js";
import { paymentService } from "../../src/server/payments/service.js";
import {
  processWebhookBatch,
  webhookInboxStatus,
} from "../../src/server/payments/inbox";

export default async function paymentWebhooks() {
  if (process.env.APP_ENV !== "staging" || process.env.RAZORPAY_MODE !== "test")
    return;
  const environment = backendConfig();
  const payments = paymentConfig();
  if (environment.local || payments.storage !== "netlify")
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

export const config = { schedule: "* * * * *" };
