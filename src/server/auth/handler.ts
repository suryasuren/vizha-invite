import { z } from "zod";
import type { readyBackend } from "../runtime";
import { BackendError } from "../environment";
import { apiError, readJSON, requireOrigin } from "../http";
import { consumeRate, rateKey } from "./rate-limit";
import { trustedClientAddress } from "../request-limits";
import { contractJSON } from "../api/contracts.js";
import { authErrorCode } from "../api/errors.js";
type Runtime = Awaited<ReturnType<typeof readyBackend>>;
const allowed = new Set([
  "/email-otp/send-verification-otp",
  "/sign-in/email-otp",
  "/sign-out",
]);
const emailSchema = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((v) => v.toLowerCase());
export async function handleAuth(
  request: Request,
  getRuntime: () => Promise<Runtime>,
) {
  try {
    const path = new URL(request.url).pathname
      .replace(/^\/api\/auth/, "")
      .replace(/\/$/, "");
    if (request.method !== "POST" || !allowed.has(path))
      return contractJSON(
        "error",
        { error: "This sign-in method is unavailable.", code: "NOT_FOUND" },
        404,
      );
    const runtime = await getRuntime();
    const { config, pool, auth } = runtime;
    requireOrigin(request, config);
    const input = (await readJSON(request)) as Record<string, unknown>;
    let body: Record<string, unknown> = {};
    if (path !== "/sign-out") {
      const email = emailSchema.safeParse(input?.email);
      if (!email.success)
        throw new BackendError(
          "Enter a valid email address.",
          400,
          "INVALID_EMAIL",
        );
      body = { email: email.data };
      if (path === "/email-otp/send-verification-otp") {
        if (
          config.environment === "staging" &&
          !config.emailAllowlist.includes(email.data)
        )
          throw new BackendError(
            "This email is not enabled for Staging. Please use an approved test email.",
            403,
            "STAGING_RECIPIENT",
          );
        if (!config.emailKey || !config.emailFrom)
          throw new BackendError("Email sign-in is temporarily unavailable.");
        body.type = "sign-in";
        for (const [label, seconds, max] of [
          ["cooldown", 60, 1],
          ["hour", 3600, 10],
        ] as const) {
          const result = await consumeRate(
            pool,
            rateKey(config.secret, `${label}:${email.data}`),
            seconds,
            max,
          );
          if (!result.allowed)
            return contractJSON(
              "error",
              {
                error: "Please wait before requesting another code.",
                code: "RATE_LIMITED",
              },
              429,
              { "Retry-After": String(result.retryAfter) },
            );
        }
      } else {
        if (typeof input.otp !== "string" || !/^\d{6}$/.test(input.otp))
          throw new BackendError(
            "Enter the six-digit code from your email.",
            400,
            "INVALID_OTP",
          );
        body.otp = input.otp;
        const result = await consumeRate(
          pool,
          rateKey(config.secret, `attempt:${email.data}`),
          300,
          15,
        );
        if (!result.allowed)
          return contractJSON(
            "error",
            {
              error: "Too many attempts. Please try again later.",
              code: "RATE_LIMITED",
            },
            429,
            { "Retry-After": String(result.retryAfter) },
          );
      }
    }
    const headers = new Headers(request.headers);
    // Never trust arbitrary forwarded headers. Netlify supplies this header; local requests share a safe bucket.
    headers.set(
      "x-vizha-client-ip",
      trustedClientAddress(request, config.local),
    );
    headers.delete("content-length");
    const response = await auth.handler(
      new Request(`${config.origin}/api/auth${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
    );
    const safeHeaders = new Headers(response.headers);
    safeHeaders.set("Cache-Control", "no-store, private");
    safeHeaders.set("Vary", "Cookie");
    safeHeaders.delete("content-length");
    if (response.ok) {
      // The authentication cookie is HttpOnly. Do not expose the library's session token in JSON.
      return contractJSON(
        "auth",
        {
          ok: true,
          expiresIn: path.includes("send-verification") ? 300 : undefined,
        },
        response.status,
        safeHeaders,
      );
    }
    let code = "AUTH_FAILED";
    try {
      code = (await response.json()).code || code;
    } catch {}
    const message =
      response.status === 429
        ? "Too many attempts. Please wait and try again."
        : config.environment === "staging" && code === "EMAIL_TEST_RECIPIENT"
          ? "This Staging sender can only email the Resend account owner. Use that email address or configure a verified sending domain."
          : path.includes("sign-in/email-otp")
            ? "The code is incorrect or has expired. Please check your email or request a new code."
            : "We couldn’t complete sign-in. Please try again shortly.";
    return contractJSON(
      "error",
      { error: message, code: authErrorCode(code, response.status) },
      response.status,
      safeHeaders,
    );
  } catch (error) {
    return apiError(error);
  }
}
