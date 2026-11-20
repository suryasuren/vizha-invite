import { z } from "zod";
import { statusErrorCode, errorCodes } from "./api/errors.js";

export class BackendError extends Error {
  constructor(
    message: string,
    public status = 503,
    public code: keyof typeof errorCodes = statusErrorCode(status),
    public readonly retryAfter?: number,
  ) {
    super(message);
  }
}
export function backendConfig(env: NodeJS.ProcessEnv = process.env) {
  const environment = env.APP_ENV || "staging";
  if (environment !== "staging" && environment !== "production")
    throw new BackendError("Invalid backend environment.");
  const prefix = environment.toUpperCase();
  const value = (key: string) => env[`${prefix}_${key}`]?.trim() || "";
  const origin =
    value("APP_ORIGIN") ||
    (environment === "staging" ? "http://127.0.0.1:5173" : "");
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new BackendError("Backend origin is not configured.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.origin !== origin ||
    url.username ||
    url.password ||
    (!local && url.protocol !== "https:") ||
    (local && !["http:", "https:"].includes(url.protocol))
  )
    throw new BackendError("Invalid backend origin.");
  if (
    environment === "production" &&
    (env.NODE_ENV !== "production" ||
      env.PRODUCTION_RELEASE !== "true" ||
      local ||
      (env.CONTEXT && env.CONTEXT !== "production"))
  )
    throw new BackendError("Production backend is disabled in this runtime.");
  if (environment === "staging" && origin === env.PRODUCTION_APP_ORIGIN)
    throw new BackendError("Staging and Production origins must be separate.");
  const databaseURL = value("DATABASE_URL");
  const databaseId = value("DATABASE_ID");
  const secret = value("AUTH_SECRET");
  if (
    !databaseURL ||
    !z.uuid().safeParse(databaseId).success ||
    secret.length < 43
  )
    throw new BackendError(
      "Authentication is not configured yet. Please try again later.",
    );
  if (
    environment === "staging" &&
    (databaseURL === env.PRODUCTION_DATABASE_URL ||
      databaseId === env.PRODUCTION_DATABASE_ID ||
      secret === env.PRODUCTION_AUTH_SECRET)
  )
    throw new BackendError(
      "Staging and Production credentials must be separate.",
    );
  const emailFrom = value("EMAIL_FROM");
  const emailKey = value("RESEND_API_KEY");
  if (
    environment === "production" &&
    (!emailFrom || /@resend\.dev\b/i.test(emailFrom))
  )
    throw new BackendError("A verified production email sender is required.");
  return {
    environment,
    origin,
    local,
    databaseURL,
    databaseCA: value("DATABASE_CA").replaceAll("\\n", "\n") || undefined,
    databaseRole:
      value("DATABASE_ROLE") ||
      decodeURIComponent(new URL(databaseURL).username).split(".")[0],
    databaseId,
    secret,
    emailFrom,
    emailKey,
    directURL: value("DATABASE_DIRECT_URL") || databaseURL,
    emailAllowlist: value("EMAIL_ALLOWLIST")
      .split(",")
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean),
    poolMax: environment === "production" ? 5 : 3,
  } as const;
}
export type BackendConfig = ReturnType<typeof backendConfig>;
