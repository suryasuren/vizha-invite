import { createHash } from "node:crypto";
import nextEnv from "@next/env";
import { blobBackend, getStore } from "../../src/server/storage/blobs.js";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { commerceHooks } from "../../src/server/commerce/orders";
import { paymentConfig } from "../../src/server/payments/config.js";
import { paymentStore } from "../../src/server/payments/store.js";
import { paymentService } from "../../src/server/payments/service.js";
import { razorpayClient } from "../../src/server/payments/razorpay.js";
import { recoveryArguments } from "./recover-payment-args.mjs";

const { fingerprint, userId } = recoveryArguments(process.argv.slice(2));
nextEnv.loadEnvConfig(process.cwd(), true);
const environment = backendConfig();
const payments = paymentConfig();
if (environment.environment !== "staging" || payments.storage === "local")
  throw Error("This recovery command is restricted to hosted test payments.");
const siteID = process.env.NETLIFY_SITE_ID;
const token = process.env.NETLIFY_AUTH_TOKEN;
// Netlify Blobs needs explicit site credentials outside the host; the
// PostgreSQL object store uses the environment's database configuration.
if (
  blobBackend() === "netlify" &&
  (!siteID || !/^[a-f0-9-]{36}$/.test(siteID) || !token)
)
  throw Error(
    "Supply the authorized site and token privately through the environment.",
  );
const pool = createPool(environment);
try {
  await assertDatabaseIdentity(pool, environment);
  await assertDatabaseSchema(pool);
  const user = await pool.query(
    'SELECT id FROM users WHERE id=$1 AND "emailVerified"=true',
    [userId],
  );
  if (user.rowCount !== 1) throw Error("Verified account required.");
  const store = paymentStore(payments, undefined, {
    storeFactory: (options) =>
      getStore({
        ...(typeof options === "string" ? { name: options } : options),
        siteID,
        token,
      }),
  });
  const api = razorpayClient(payments, (url, options) => {
    if (options?.method !== "GET")
      throw Error(
        "Operator recovery cannot create or modify provider resources.",
      );
    return fetch(url, options);
  });
  const service = paymentService({
    config: payments,
    store,
    api,
    ...commerceHooks(pool),
  });
  const result = await service.recoverClaim(
    fingerprint,
    `user:staging:${userId}`,
    userId,
  );
  console.log(
    JSON.stringify({
      status: "PASS",
      mode: "test",
      paymentStatus: result.status,
      orderReference: createHash("sha256").update(result.orderId).digest("hex"),
      providerWrites: 0,
    }),
  );
} catch {
  console.error(
    JSON.stringify({
      status: "UNAVAILABLE",
      message:
        "Recovery did not complete. Keep the original claim; inspect identity, storage and the provider receipt through authorized tools. Never reset the claim to retry an Orders POST.",
    }),
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
