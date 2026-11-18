import { createHmac, timingSafeEqual } from "node:crypto";
import { PaymentError } from "./config.js";
import { decodeJSONBody, readRequestBody } from "../request-body.js";

export function validSignature(message, signature, secret) {
  if (
    typeof signature !== "string" ||
    !/^[a-f0-9]{64}$/i.test(signature) ||
    !secret
  )
    return false;
  const expected = createHmac("sha256", secret).update(message).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export function razorpayClient(
  config,
  fetcher = fetch,
  { timeoutMs = 12000 } = {},
) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 12000)
    throw new TypeError("Invalid payment provider deadline.");
  return async (path, body) => {
    let response;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      response = await fetcher(`https://api.razorpay.com/v1/${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.secret}`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) throw Error("provider");
      const bytes = await readRequestBody(
        {
          headers: response.headers,
          body: response.body,
          signal: controller.signal,
        },
        1024 * 1024,
        timeoutMs,
      );
      const result = decodeJSONBody(bytes);
      if (!result || typeof result !== "object" || Array.isArray(result))
        throw Error("provider");
      return result;
    } catch {
      // Never return provider bodies, credentials or customer information.
      throw new PaymentError(
        "Razorpay could not be reached. Check payment status before trying again.",
        502,
      );
    } finally {
      clearTimeout(timer);
      if (response?.body && !response.body.locked)
        void response.body.cancel().catch(() => {});
    }
  };
}
