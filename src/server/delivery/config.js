// Server-only settings shared by the worker, sender and setup checks.
export const attachmentBudget = 18 * 1024 * 1024;
export const testSender = "Vizha Invites <onboarding@resend.dev>";
const address = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;

export function mailbox(value) {
  if (typeof value !== "string" || /[\r\n]/.test(value)) return null;
  const trimmed = value.trim();
  const match = /^(?:[^<>]+\s)?<([^<>]+)>$/.exec(trimmed);
  const email = match ? match[1] : trimmed;
  return address.test(email) ? email.toLowerCase() : null;
}

export function deliverySettings(env = process.env) {
  const errors = [];
  const mode = env.EMAIL_DELIVERY_MODE || "test";
  if (!["test", "live"].includes(mode))
    errors.push("EMAIL_DELIVERY_MODE must be test or live.");
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) errors.push("RESEND_API_KEY is not configured.");
  else if (/\s/.test(apiKey))
    errors.push("RESEND_API_KEY contains whitespace.");
  const testEmail = mailbox(env.RESEND_TEST_EMAIL);
  if (mode === "test" && !testEmail)
    errors.push(
      "Set RESEND_TEST_EMAIL to the email address on your Resend account.",
    );
  const from = mode === "test" ? testSender : env.RESEND_FROM?.trim();
  const fromEmail = mailbox(from);
  if (!fromEmail || (mode === "live" && fromEmail.endsWith("@resend.dev")))
    errors.push(
      "Configure a verified-domain RESEND_FROM before live delivery.",
    );
  const replyTo = env.RESEND_REPLY_TO?.trim();
  if (replyTo && !mailbox(replyTo))
    errors.push("RESEND_REPLY_TO must be a valid email address.");
  if (
    Object.keys(env).some(
      (key) =>
        key.startsWith("NEXT_PUBLIC_") &&
        /RESEND|EMAIL.*SECRET/.test(key) &&
        env[key],
    )
  )
    errors.push(
      "Remove email credentials from NEXT_PUBLIC_ variables; they must remain server-only.",
    );
  return { mode, apiKey, testEmail, from, replyTo, errors };
}

export function configuredSiteURL(env = process.env) {
  const url = new URL(env.SITE_URL || "https://vizhainvite.netlify.app");
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hostname.endsWith(".example")
  )
    throw new Error("SITE_URL must be the real HTTPS website address.");
  return url.origin;
}

// Status only. This intentionally excludes API key and address values.
export function configurationReport(env = process.env) {
  const config = deliverySettings(env);
  let siteReady = true;
  try {
    configuredSiteURL(env);
  } catch {
    siteReady = false;
  }
  return {
    mode: config.mode,
    apiKey: config.apiKey ? "present (not verified with Resend)" : "missing",
    testRecipient: config.testEmail ? "configured" : "missing",
    sender:
      config.mode === "test"
        ? "Resend test sender"
        : mailbox(config.from)
          ? "configured (domain verification required)"
          : "missing",
    siteURL: siteReady ? "configured" : "invalid",
    errors: [
      ...config.errors,
      ...(!siteReady
        ? ["Set SITE_URL to the real HTTPS website address."]
        : []),
    ],
  };
}
