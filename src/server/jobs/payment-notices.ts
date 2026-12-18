import { backendConfig } from "../environment";
import { assertDatabaseIdentity, createPool } from "../database/pool";
import { assertDatabaseSchema } from "../database/schema";
import { sendNotice } from "../payments/notices";
import { createResendSender } from "../delivery/resend.js";

export default async function paymentNotices() {
  if (process.env.PAYMENT_NOTICES_ENABLED !== "true") return;
  const config = backendConfig();
  if (
    config.environment !== "production" ||
    process.env.RAZORPAY_MODE !== "live" ||
    process.env.EMAIL_DELIVERY_MODE !== "live"
  )
    throw Error(
      "Customer notices require live payment and email environments.",
    );
  const pool = createPool(config, false, 1);
  try {
    await assertDatabaseIdentity(pool, config);
    await assertDatabaseSchema(pool);
    const send = createResendSender();
    const signal = AbortSignal.timeout(24000);
    for (let i = 0; i < 4 && !signal.aborted; i++)
      await sendNotice(pool, send, config.origin, signal);
  } finally {
    await pool.end();
  }
}
