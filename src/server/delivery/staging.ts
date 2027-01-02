import type { BackendConfig } from "../environment";
import { mailbox } from "./config.js";

// The web app and the delivery worker must opt in to the same mailbox.
// The address is never taken from a checkout request or a provider callback.
export function stagingDeliveryRecipient(
  backend: Pick<BackendConfig, "environment" | "emailAllowlist">,
  env: NodeJS.ProcessEnv = process.env,
) {
  const recipient = mailbox(env.STAGING_DELIVERY_TEST_EMAIL);
  return backend.environment === "staging" &&
    env.APP_ENV === "staging" &&
    env.RAZORPAY_MODE === "test" &&
    env.EMAIL_DELIVERY_MODE === "test" &&
    // Older staging services use the original name for this mailbox switch.
    (env.STAGING_INVITATION_TEST_DELIVERY ??
      env.STAGING_VIDEO_TEST_DELIVERY) === "true" &&
    recipient &&
    backend.emailAllowlist.includes(recipient)
    ? recipient
    : null;
}
