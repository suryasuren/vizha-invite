import { statusErrorCode } from "../api/errors.js";
import { blobBackend } from "../storage/blobs.js";
export class PaymentError extends Error {
  constructor(message, status = 400, code = statusErrorCode(status)) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function paymentConfig(env = process.env, now = Date.now()) {
  if (
    env.RAZORPAY_MODE !== "test" ||
    !/^rzp_test_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID || "") ||
    !env.RAZORPAY_KEY_SECRET ||
    !/^[a-f0-9]{64}$/i.test(env.PAYMENT_DATA_KEY || "")
  )
    throw new PaymentError(
      "Test payments are not configured. Please try again later.",
      503,
    );
  const storage = env.PAYMENT_STORE || blobBackend(env);
  if (
    !["local", "netlify", "postgres"].includes(storage) ||
    (storage === "local" && env.NETLIFY)
  )
    throw new PaymentError("Payment storage is not configured.", 503);
  const current = env.RAZORPAY_WEBHOOK_SECRET;
  const previous = env.RAZORPAY_WEBHOOK_SECRET_PREVIOUS;
  const retirement = env.RAZORPAY_WEBHOOK_SECRET_PREVIOUS_EXPIRES_AT || "";
  const expiresAt = Date.parse(retirement);
  if (
    previous &&
    (!current ||
      previous === current ||
      !Number.isFinite(now) ||
      !Number.isFinite(expiresAt) ||
      new Date(expiresAt).toISOString() !== retirement ||
      expiresAt - now > 26 * 3600000)
  )
    throw new PaymentError("Webhook rotation is not configured safely.", 503);
  return {
    keyId: env.RAZORPAY_KEY_ID,
    secret: env.RAZORPAY_KEY_SECRET,
    dataKey: env.PAYMENT_DATA_KEY,
    webhookSecrets: [
      current,
      previous && expiresAt > now ? previous : null,
    ].filter(Boolean),
    storage,
  };
}
