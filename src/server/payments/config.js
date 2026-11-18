import { statusErrorCode } from "../api/errors.js";
export class PaymentError extends Error {
  constructor(message, status = 400, code = statusErrorCode(status)) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function paymentConfig(env = process.env) {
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
  const storage = env.PAYMENT_STORE || "netlify";
  if (
    !["local", "netlify"].includes(storage) ||
    (storage === "local" && env.NETLIFY)
  )
    throw new PaymentError("Payment storage is not configured.", 503);
  return {
    keyId: env.RAZORPAY_KEY_ID,
    secret: env.RAZORPAY_KEY_SECRET,
    dataKey: env.PAYMENT_DATA_KEY,
    webhookSecrets: [
      env.RAZORPAY_WEBHOOK_SECRET,
      env.RAZORPAY_WEBHOOK_SECRET_PREVIOUS,
    ].filter(Boolean),
    storage,
  };
}
