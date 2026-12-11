import { deliverySettings, mailbox } from "./config.js";
import { blobBackend } from "../storage/blobs.js";

export function deliveryWorkerConfig(backend, env = process.env) {
  if (!["staging", "production"].includes(backend.environment))
    throw Error("Invalid delivery environment.");
  const prefix = backend.environment.toUpperCase();
  const value = (key) => env[`${prefix}_DELIVERY_${key}`]?.trim() || "";
  if (value("ENABLED") !== "true") throw Error("Delivery worker is disabled.");
  if (
    Object.keys(env).some(
      (key) =>
        key.startsWith("NEXT_PUBLIC_") &&
        /RESEND|DELIVERY.*(?:KEY|TOKEN)/.test(key) &&
        env[key],
    )
  )
    throw Error("Delivery credentials must remain server-only.");
  const sender = {
    EMAIL_DELIVERY_MODE: backend.environment === "production" ? "live" : "test",
    RESEND_API_KEY: value("RESEND_API_KEY"),
    RESEND_FROM: value("EMAIL_FROM"),
    RESEND_TEST_EMAIL: value("TEST_EMAIL"),
    RESEND_REPLY_TO: value("REPLY_TO"),
  };
  const checked = deliverySettings(sender);
  if (checked.errors.length) throw Error("Delivery sender is not configured.");
  if (
    backend.environment === "staging" &&
    !backend.emailAllowlist.includes(mailbox(sender.RESEND_TEST_EMAIL))
  )
    throw Error("Delivery test recipient must be enabled for Staging.");
  const dataKey = value("PAYLOAD_KEY");
  const keyId = value("PAYLOAD_KEY_ID");
  const siteID = value("BLOBS_SITE_ID");
  const token = value("BLOBS_TOKEN");
  let previousKeys;
  try {
    previousKeys = JSON.parse(value("PREVIOUS_PAYLOAD_KEYS") || "{}");
  } catch {
    throw Error("Delivery retained keys are invalid.");
  }
  if (
    !/^[0-9a-f]{64}$/i.test(dataKey) ||
    !/^[a-zA-Z0-9_-]{1,32}$/.test(keyId) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      siteID,
    ) ||
    !token ||
    /\s/.test(token) ||
    !previousKeys ||
    typeof previousKeys !== "object" ||
    Array.isArray(previousKeys) ||
    Object.keys(previousKeys).length > 3 ||
    Object.entries(previousKeys).some(
      ([id, key]) =>
        id === keyId ||
        !/^[a-zA-Z0-9_-]{1,32}$/.test(id) ||
        typeof key !== "string" ||
        !/^[0-9a-f]{64}$/i.test(key),
    )
  )
    throw Error("Delivery payload storage is not configured.");
  const other = prefix === "PRODUCTION" ? "STAGING" : "PRODUCTION";
  const allKeys = [dataKey, ...Object.values(previousKeys)].map((key) =>
    key.toLowerCase(),
  );
  const protectedKeys = [
    backend.secret,
    env.PAYMENT_DATA_KEY,
    env[`${other}_DELIVERY_PAYLOAD_KEY`],
  ]
    .filter((key) => typeof key === "string")
    .map((key) => key.toLowerCase());
  if (
    new Set(allKeys).size !== allKeys.length ||
    allKeys.some((key) => protectedKeys.includes(key))
  )
    throw Error(
      "Delivery keys must be distinct from other purposes and environments.",
    );
  for (const key of [
    "RESEND_API_KEY",
    "PAYLOAD_KEY",
    "BLOBS_SITE_ID",
    "BLOBS_TOKEN",
  ])
    if (value(key) === env[`${other}_DELIVERY_${key}`]?.trim())
      throw Error(
        "Delivery environments must use separate credentials and sites.",
      );
  const siteURL = new URL(backend.origin);
  if (siteURL.protocol !== "https:" || siteURL.origin !== backend.origin)
    throw Error("Delivery email links require the configured HTTPS website.");
  return {
    siteURL: siteURL.origin,
    sender,
    payloads: {
      environment: backend.environment,
      dataKey,
      keyId,
      previousKeys,
      siteID,
      token,
      storage: blobBackend(env),
    },
  };
}
