import nextEnv from "@next/env";
import { paymentConfig } from "../../src/server/payments/config.js";
import { paymentStore } from "../../src/server/payments/store.js";
import { razorpayClient } from "../../src/server/payments/razorpay.js";
nextEnv.loadEnvConfig(process.cwd());
try {
  const config = paymentConfig();
  const store = paymentStore(config);
  await store.get("configuration-check");
  console.log(
    `Mode: test; storage: ${config.storage}; encrypted storage: accessible`,
  );
  console.log(
    `Webhook secret: ${config.webhookSecrets.length ? "configured (dashboard registration must be checked separately)" : "missing"}`,
  );
  if (process.argv.includes("--remote")) {
    const result = await razorpayClient(config)("orders?count=1");
    if (result.entity !== "collection")
      throw Error("Unexpected Razorpay response");
    console.log(
      "Razorpay Test Mode credentials: verified by read-only API request",
    );
  }
} catch {
  console.error(
    "Payment configuration check failed. Check server-only test keys, PAYMENT_DATA_KEY, and the payment storage connection. No credentials were printed.",
  );
  process.exitCode = 1;
}
