import { createHmac } from "node:crypto";
import { decodeJSONBody, readRequestBody } from "../request-body.js";
import { BackendError, type BackendConfig } from "../environment";
import type { Pool } from "pg";
import { memberRights } from "../admin/membership";

// For admin sign-in only, an owner's saved grant approves that address for
// staging mail. Never add it to the shared customer or delivery allowlist.
export async function checkOtpRecipient(
  config: BackendConfig,
  email: string,
  adminPool?: Pool,
) {
  const address = email.toLowerCase();
  if (
    config.environment !== "staging" ||
    config.emailAllowlist.includes(address)
  )
    return;
  if (adminPool) {
    // A test sender cannot deliver to other people. Fail before generating
    // a code, without revealing whether an address has a workspace role.
    if (/@resend\.dev\b/i.test(config.emailFrom))
      throw new BackendError(
        "This site uses a test sender. Ask the owner to verify a sending domain in Resend before signing in.",
        503,
        "EMAIL_TEST_RECIPIENT",
      );
    if (await memberRights(adminPool, config.environment, address)) return;
  }
  throw new BackendError(
    adminPool
      ? "Use the email address invited by your workspace owner."
      : "This email is not enabled for Staging. Please use an approved test email.",
    403,
    "STAGING_RECIPIENT",
  );
}

export function otpSender(
  config: BackendConfig,
  request: typeof fetch = fetch,
  adminPool?: Pool,
) {
  return async ({ email, otp }: { email: string; otp: string }) => {
    if (!config.emailKey || !config.emailFrom)
      throw new BackendError("Email sign-in is temporarily unavailable.");
    await checkOtpRecipient(config, email, adminPool);
    const idempotency = createHmac("sha256", config.secret)
      .update(`${email}:${otp}:${Math.floor(Date.now() / 300000)}`)
      .digest("hex");
    await sendAccountEmail(
      config,
      email,
      `auth-${config.environment}-${idempotency}`,
      {
        subject: `${otp} is your Vizha Invites sign-in code`,
        text: `Your Vizha Invites sign-in code is ${otp}. It expires in 5 minutes and can be used once. Do not share it. If you did not request this code, ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:32px;color:#231f20"><h1 style="color:#851b40;font-size:24px">Vizha Invites</h1><h2>Your sign-in code</h2><p>Enter this code to continue:</p><p style="font-size:32px;letter-spacing:8px;font-weight:bold;color:#851b40">${otp}</p><p>Valid for 5 minutes. This code can be used once.</p><p>Do not share this code. If you did not request it, you can ignore this email.</p></div>`,
      },
      "We couldn’t send your code. Please try again shortly.",
      request,
    );
  };
}

export async function sendAccountEmail(
  config: BackendConfig,
  email: string,
  key: string,
  message: { subject: string; text: string; html?: string },
  failure: string,
  request: typeof fetch = fetch,
) {
  const signal = AbortSignal.timeout(15000);
  const response = await request("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${config.emailKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({
      from: config.emailFrom,
      to: [email],
      ...message,
    }),
    signal,
  });
  const unavailable = () => new BackendError(failure, 503, "EMAIL_UNAVAILABLE");
  let acknowledgement;
  try {
    if (
      !/^application\/json(?:;|$)/i.test(
        response.headers.get("content-type") || "",
      )
    )
      throw unavailable();
    acknowledgement = decodeJSONBody(
      await readRequestBody(
        {
          headers: response.headers,
          body: response.body,
          signal,
        },
        64 * 1024,
      ),
    );
  } catch {
    void response.body?.cancel().catch(() => {});
    throw unavailable();
  }
  if (!response.ok) {
    if (response.status === 403 && /@resend\.dev\b/i.test(config.emailFrom)) {
      const details = acknowledgement;
      if (
        typeof details?.message === "string" &&
        /only send testing emails to your own email/i.test(details.message)
      )
        throw new BackendError(
          "This Staging sender can only email the Resend account owner. Use that email address or configure a verified sending domain.",
          503,
          "EMAIL_TEST_RECIPIENT",
        );
    }
    throw unavailable();
  }
  if (
    typeof acknowledgement?.id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(acknowledgement.id)
  )
    throw unavailable();
}
