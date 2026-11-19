import { contractJSON } from "../api/contracts.js";
import { reportFailure } from "../observability.js";
import { PaymentError } from "./config.js";
import { RequestBodyError } from "../request-body.js";

export async function paymentFailure(error) {
  const { BackendError } = await import("../environment.ts");
  if (error instanceof BackendError)
    return contractJSON(
      "error",
      { error: error.message, code: error.code },
      error.status,
      error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {},
    );
  if (error instanceof RequestBodyError)
    error = new PaymentError(error.message, error.status);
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
