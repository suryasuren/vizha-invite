import { scanDisputes } from "../payments/disputes";
import { reconcileDue, dailySettlement } from "../payments/recovery";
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
    const api = razorpayClient(payments, fetch, { signal });
    const service = paymentService({
      config: payments,
      store: paymentStore(payments, undefined, { signal }),
      api,
      ...commerceHooks(pool, environment),
    });
    const [result, checked, report, disputes] = await Promise.all([
      processWebhookBatch(
        pool,
        (event) => service.processWebhook(event),
        signal,
      ),
      reconcileDue(pool, "test", service.recheck, signal),
      scanDisputes(pool, (path) => api(path, undefined), signal).catch(
        () => "review",
      ),
      dailySettlement(pool, "test", (path) => api(path, undefined)).then(
        () => "ok",
        () => "review",
      ),
    ]);
    const queue = await webhookInboxStatus(pool);
    console.log(
      JSON.stringify({
        event: "payment.webhook.worker",
        ...result,
        checked,
        report,
        disputes,
        queue,
      }),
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
