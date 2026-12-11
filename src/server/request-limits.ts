import { isIP } from "node:net";
import type { Pool } from "pg";
import { BackendError, type BackendConfig } from "./environment";
import { consumeRate, rateKey } from "./auth/rate-limit";

export const requestPolicies = {
  "admin:prepare": { seconds: 60, maximum: 6 },
  "admin:read": { seconds: 60, maximum: 240 },
  "admin:write": { seconds: 60, maximum: 720 },
  "delivery:read": { seconds: 60, maximum: 30 },
  "photos:read": { seconds: 60, maximum: 180 },
  "photos:write": { seconds: 60, maximum: 120 },
  "catalogue:read": { seconds: 60, maximum: 120 },
  "cart:read": { seconds: 60, maximum: 120 },
  "cart:write": { seconds: 60, maximum: 60 },
  "orders:read": { seconds: 60, maximum: 120 },
  "profile:write": { seconds: 60, maximum: 10 },
} as const;

export function trustedClientAddress(
  request: Request,
  local: boolean,
  netlify = process.env.NETLIFY === "true",
  trustedHeader = process.env.TRUSTED_CLIENT_IP_HEADER?.trim().toLowerCase(),
) {
  if (local) return "127.0.0.1";
  // Another host's proxy header is trusted only when explicitly configured after
  // verifying that the host overwrites it (never a client-appendable list).
  const header = netlify
    ? "x-nf-client-connection-ip"
    : trustedHeader && /^[a-z0-9-]{1,64}$/.test(trustedHeader)
      ? trustedHeader
      : null;
  const address = header ? request.headers.get(header)?.trim() : null;
  // Other forwarded headers are client-controlled. Unknown peers share a bounded bucket.
  return address && isIP(address) ? address.toLowerCase() : "unknown";
}

export async function limitOperation(
  pool: Pool,
  config: Pick<BackendConfig, "secret" | "environment">,
  operation: keyof typeof requestPolicies,
  identity: string,
) {
  const policy = requestPolicies[operation];
  const result = await consumeRate(
    pool,
    rateKey(config.secret, `${config.environment}:${operation}:${identity}`),
    policy.seconds,
    policy.maximum,
  );
  if (!result.allowed)
    throw new BackendError(
      "Too many requests. Please wait and try again.",
      429,
      "RATE_LIMITED",
      result.retryAfter!,
    );
}
