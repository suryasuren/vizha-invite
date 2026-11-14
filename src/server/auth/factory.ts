import { createHmac } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins";
import { PostgresDialect } from "kysely";
import type { Pool } from "pg";
import type { BackendConfig } from "../environment";
import { otpSender } from "./email";
import { consumeRate, rateKey } from "./rate-limit";
import { apiError } from "../http";

export function createAuthentication(
  config: BackendConfig,
  pool: Pool,
  send = otpSender(config),
) {
  const delivery = new AsyncLocalStorage<{ error?: unknown }>();
  const auth = betterAuth({
    appName: "Vizha Invites",
    baseURL: config.origin,
    secret: config.secret,
    database: {
      dialect: new PostgresDialect({ pool }),
      type: "postgres",
      transaction: true,
    },
    trustedOrigins: [config.origin],
    user: {
      modelName: "users",
      changeEmail: { enabled: false },
      deleteUser: { enabled: false },
    },
    session: {
      modelName: "auth_sessions",
      expiresIn: 7 * 86400,
      updateAge: 86400,
      freshAge: 900,
      cookieCache: { enabled: false },
    },
    account: {
      modelName: "auth_accounts",
      encryptOAuthTokens: true,
      accountLinking: { enabled: false },
    },
    verification: { modelName: "auth_verifications", storeInDatabase: true },
    emailAndPassword: { enabled: false },
    // Google and all other social providers are intentionally disabled.
    socialProviders: {},
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      customStorage: {
        consume: (key, rule) =>
          consumeRate(
            pool,
            rateKey(config.secret, `auth:${key}`),
            rule.window,
            rule.max,
          ),
      },
    },
    advanced: {
      cookiePrefix: `vizha-${config.environment}`,
      useSecureCookies: !config.local || config.origin.startsWith("https:"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      ipAddress: { ipAddressHeaders: ["x-vizha-client-ip"] },
    },
    logger: { disabled: true },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        resendStrategy: "rotate",
        storeOTP: {
          hash: async (otp) =>
            createHmac("sha256", config.secret)
              .update(`email-otp:${otp}`)
              .digest("hex"),
        },
        sendVerificationOTP: async (data) => {
          try {
            await send(data);
          } catch (error) {
            const attempt = delivery.getStore();
            if (attempt) attempt.error = error;
            throw error;
          }
        },
      }),
    ],
  });
  return {
    ...auth,
    handler: (request: Request) => {
      const attempt: { error?: unknown } = {};
      return delivery.run(attempt, async () => {
        // Better Auth awaits delivery by default but intentionally catches its
        // errors. Report provider rejection accurately, isolated per request.
        // Do not configure backgroundTasks for this synchronous delivery flow.
        const response = await auth.handler(request);
        return attempt.error ? apiError(attempt.error) : response;
      });
    },
  };
}
