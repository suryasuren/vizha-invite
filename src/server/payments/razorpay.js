import { createHmac, timingSafeEqual } from "node:crypto";
import { PaymentError } from "./config.js";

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

export function razorpayClient(config, fetcher = fetch) {
  return async (path, body) => {
    let response;
    try {
      response = await fetcher(`https://api.razorpay.com/v1/${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.secret}`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) throw Error("provider");
      return await response.json();
    } catch {
      // Never return provider bodies, credentials or customer information.
      throw new PaymentError(
        "Razorpay could not be reached. Check payment status before trying again.",
        502,
      );
    }
  };
}
