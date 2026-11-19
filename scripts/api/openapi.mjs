import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import {
  requestSchemas,
  responseSchemas,
} from "../../src/server/api/contracts.js";
import { errorCodes } from "../../src/server/api/errors.js";

const privateCache = "no-store, private";
const readLimit =
  "120 per 60 seconds per account; catalogue uses the trusted client address.";
const operations = [
  [
    "/health/",
    "get",
    "health",
    null,
    "health",
    "public",
    "Global hosted ingress limit applies; no account required.",
    "read-only",
  ],
  [
    "/session/",
    "get",
    "session",
    null,
    "session",
    "optional",
    "No account-based limit; global hosted ingress limit applies.",
    "read-only",
  ],
  [
    "/auth/email-otp/send-verification-otp/",
    "post",
    "sendOTP",
    "otp",
    "auth",
    "origin",
    "1 per 60 seconds and 10 per hour per email; shared authentication IP limit 60/minute.",
    "No automatic retry; resend rotates the challenge.",
  ],
  [
    "/auth/sign-in/email-otp/",
    "post",
    "signIn",
    "signIn",
    "auth",
    "origin",
    "15 attempts per 300 seconds per email; 5 attempts per OTP; shared authentication IP limit 60/minute.",
    "Challenge consumed once; a replay cannot create another session.",
  ],
  [
    "/auth/sign-out/",
    "post",
    "signOut",
    "signOut",
    "auth",
    "optional-origin",
    "Shared authentication IP limit 60/minute.",
    "Revocation is repeatable; signed-out state is final.",
  ],
  [
    "/profile/",
    "post",
    "saveProfile",
    "profile",
    "profile",
    "session-origin",
    "10 per 60 seconds per account.",
    "Upsert profile; each successful call records an audit event.",
  ],
  [
    "/cart/",
    "get",
    "readCart",
    null,
    "cart",
    "onboarded",
    readLimit,
    "read-only",
  ],
  [
    "/cart/",
    "put",
    "replaceCart",
    "cart",
    "cartWrite",
    "onboarded-origin",
    "60 per 60 seconds per account.",
    "Compare revision; a stale retry returns 409; refetch before retry.",
  ],
  [
    "/cart/items/{id}/",
    "put",
    "saveCartItem",
    "cartItem",
    "cart",
    "onboarded-origin",
    "60 per 60 seconds per account.",
    "Compare expectedUpdatedAt; stale writes return 409. Item.id must equal path id.",
  ],
  [
    "/cart/items/{id}/",
    "delete",
    "removeCartItem",
    "cartItem",
    "cart",
    "onboarded-origin",
    "60 per 60 seconds per account.",
    "Compare expectedUpdatedAt; removing an absent item succeeds without incrementing revision.",
  ],
  [
    "/catalogue/",
    "get",
    "catalogue",
    null,
    "catalogue",
    "public",
    readLimit,
    "read-only",
  ],
  [
    "/storefront/catalogue/",
    "get",
    "storefront",
    null,
    "storefront",
    "public",
    readLimit,
    "read-only",
  ],
  [
    "/orders/",
    "get",
    "orders",
    null,
    "orders",
    "onboarded",
    readLimit,
    "read-only",
  ],
  [
    "/payments/config/",
    "get",
    "paymentConfig",
    null,
    "paymentConfig",
    "optional",
    "No account-based limit; global hosted ingress limit applies. Cross-site browser requests rejected.",
    "read-only",
  ],
  [
    "/payments/orders/",
    "post",
    "createPaymentOrder",
    "paymentOrder",
    "paymentOrder",
    "onboarded-origin",
    "1 per 3 seconds per account.",
    "Server SHA-256 fingerprint of account and canonical persisted purchase. Immutable claim prevents repeated provider POST; uncertain results require reconciliation.",
  ],
  [
    "/payments/status/",
    "post",
    "paymentStatus",
    "paymentStatus",
    "paymentStatus",
    "onboarded-origin",
    "1 per second per account/action.",
    "Reconcile provider state into durable order/payment records; repeated calls cannot duplicate purchases.",
  ],
  [
    "/payments/verify/",
    "post",
    "verifyPayment",
    "paymentVerify",
    "paymentStatus",
    "onboarded-origin",
    "1 per second per account/action.",
    "HMAC plus provider reconciliation; repeated confirmations cannot duplicate purchases.",
  ],
  [
    "/payments/webhook/",
    "post",
    "paymentWebhook",
    "webhook",
    "webhook",
    "webhook",
    "Provider retries retained; ingress budget must be configured at the edge.",
    "Signature over exact raw bytes; acknowledge only after durable inbox insertion. A bounded scheduled worker reconciles authoritative provider state before marking the event processed. Duplicate IDs with changed bytes are rejected; concurrent effects remain guarded by database constraints. No timestamp cutoff: delayed legitimate retries remain valid.",
  ],
];
const schemas = {};
function addSchema(name, schema, io) {
  const generated = z.toJSONSchema(schema, { io });
  delete generated.$schema;
  // Zod's recursive JSON DTO uses local definitions; anchor them in its component.
  const rebase = (value) => {
    if (!value || typeof value !== "object") return;
    if (value.$ref === "#") value.$ref = `#/components/schemas/${name}`;
    if (typeof value.$ref === "string" && value.$ref.startsWith("#/$defs/"))
      value.$ref = `#/components/schemas/${name}/${value.$ref.slice(2)}`;
    for (const item of Object.values(value)) rebase(item);
  };
  rebase(generated);
  schemas[name] = generated;
}
for (const [name, schema] of Object.entries(requestSchemas))
  addSchema(`${name}Request`, schema, "input");
for (const [name, schema] of Object.entries(responseSchemas))
  addSchema(`${name}Response`, schema, "output");
const content = (name) => ({
  "application/json": { schema: { $ref: `#/components/schemas/${name}` } },
});
const paths = {};
const errorResponses = {};
for (const [
  path,
  method,
  operationId,
  input,
  output,
  auth,
  rate,
  replay,
] of operations) {
  const cookie = auth.includes("session") || auth.includes("onboarded");
  const origin = auth.includes("origin");
  const parameters = [];
  if (origin)
    parameters.push({
      name: "Origin",
      in: "header",
      required: true,
      schema: { type: "string", format: "uri" },
      description:
        "Must match the configured application origin. Cross-site fetches are rejected.",
    });
  if (path.includes("{id}"))
    parameters.push({
      name: "id",
      in: "path",
      required: true,
      schema: { type: "string", pattern: "^[a-zA-Z0-9-]{1,80}$" },
    });
  if (["catalogue", "storefront", "orders"].includes(operationId))
    parameters.push({
      name: "page",
      in: "query",
      schema: { type: "integer", minimum: 1, maximum: 10000, default: 1 },
      description:
        "Single decimal value only; no leading zero, sign, whitespace or duplicate parameter. Fixed page size: 50 catalogue, 20 orders. hasMore uses one lookahead row. Stable ordering within a read; offset pages can shift under concurrent changes.",
    });
  if (operationId === "catalogue")
    parameters.push({
      name: "category",
      in: "query",
      schema: { type: "string", pattern: "^[a-z][a-z0-9-]{1,79}$" },
      description:
        "One active category slug; unknown valid slug returns an empty page.",
    });
  if (auth === "webhook")
    parameters.push({
      name: "x-razorpay-event-id",
      in: "header",
      required: true,
      schema: { type: "string", pattern: "^[A-Za-z0-9_-]{1,100}$" },
    });
  const headers = {
    "X-Request-ID": {
      schema: { type: "string", format: "uuid" },
      description:
        "Server-generated correlation identifier. Incoming values are ignored.",
    },
    "Cache-Control": {
      schema: { type: "string" },
      description:
        operationId === "catalogue" ? "public, max-age=30" : privateCache,
    },
  };
  const responses = {
    200: {
      description: "Successful operation; existing v1 fields retained.",
      headers,
      content: content(`${output}Response`),
    },
  };
  if (output === "health")
    responses["503"] = {
      description: "Database identity/schema unavailable.",
      headers,
      content: content("healthResponse"),
    };
  else {
    for (const status of [
      400, 401, 403, 404, 408, 409, 413, 415, 429, 500, 502, 503,
    ]) {
      errorResponses[`Error${status}`] ||= {
        description:
          status === 429
            ? "Wait Retry-After seconds before another attempt."
            : "See error.code; failed mutations must not be blindly replayed.",
        headers: {
          "X-Request-ID": headers["X-Request-ID"],
          "Cache-Control": {
            schema: { type: "string" },
            description: privateCache,
          },
          ...(status === 429
            ? {
                "Retry-After": {
                  schema: { type: "string", pattern: "^[0-9]+$" },
                },
              }
            : {}),
        },
        content: content("errorResponse"),
      };
      responses[status] = { $ref: `#/components/responses/Error${status}` };
    }
  }
  const bodyBytes = [
    "replaceCart",
    "saveCartItem",
    "removeCartItem",
    "createPaymentOrder",
  ].includes(operationId)
    ? 4194304
    : auth === "webhook"
      ? 1048576
      : 16384;
  (paths[`/api${path}`] ||= {})[method] = {
    operationId,
    summary: operationId.replace(/([A-Z])/g, " $1"),
    security:
      auth === "webhook"
        ? [{ webhookSignature: [] }]
        : cookie
          ? [{ sessionCookie: [] }]
          : [],
    parameters,
    ...(input
      ? { requestBody: { required: true, content: content(`${input}Request`) } }
      : {}),
    responses,
    "x-auth-policy": auth,
    "x-rate-policy": rate,
    "x-hosted-ingress-policy":
      "Netlify: 240 requests per 60 seconds per domain and client IP across /api paths, in addition to account/action limits. Enforcement can lag by up to 10 seconds. Excess requests are rewritten to a no-store JSON 429 with Retry-After: 60.",
    "x-idempotency-policy": replay,
    "x-body-limit-bytes": input ? bodyBytes : 0,
    "x-timeout-policy":
      "After invocation: request body 15 seconds; PostgreSQL connection 5 seconds and statement 15 seconds; Razorpay headers+body 12 seconds. Netlify synchronous execution has a 60-second hard ceiling. Pre-invocation uploads are host-buffered; isolated staging returned HTTP 408 after approximately 60 seconds without upload progress. Platform rejections may be non-JSON. Browser API calls have a separate 15-second deadline; uncertain writes require state reconciliation before retry.",
    "x-production-checkout": path.startsWith("/payments/")
      ? "Disabled until production payment and delivery release acceptance."
      : undefined,
  };
}
const document = {
  openapi: "3.1.1",
  info: {
    title: "Vizha Invite first-party API",
    version: "1.0.0",
    description:
      "Existing /api routes are compatibility version 1. Additive fields may be introduced; clients must ignore unknown response fields. Breaking changes require an explicit new version and migration window. See docs/api/README.md for gates and exclusions.",
  },
  servers: [{ url: "/" }],
  paths,
  components: {
    schemas,
    responses: errorResponses,
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "__Secure-vizha-production.session_token",
        description:
          "HttpOnly, Secure, SameSite=Lax. Staging uses vizha-staging; local HTTP omits __Secure-. Tokens are never returned in JSON.",
      },
      webhookSignature: {
        type: "apiKey",
        in: "header",
        name: "x-razorpay-signature",
        description:
          "HMAC SHA-256 of exact raw request bytes using configured current or previous webhook secret.",
      },
    },
  },
  "x-error-codes": errorCodes,
  "x-route-exceptions": {
    "/api/auth/{unavailablePath}/":
      "Catch-all GET and non-allowlisted POST return 404 NOT_FOUND. No generic Better Auth endpoints are exposed.",
    "/api/dev/review-email/":
      "Development-only operator tool. GET 404 when disabled; POST 403 in production before spawning or sending. Not a production email API.",
    "HEAD/OPTIONS":
      "Next automatically supplies HEAD for GET handlers and OPTIONS with Allow. Unsupported verbs return framework 405 with empty body. Do not parse these as JSON errors.",
  },
};
const target = new URL("../../docs/api/openapi.json", import.meta.url);
const serialized = JSON.stringify(document, null, 2) + "\n";
if (process.argv.includes("--write")) await writeFile(target, serialized);
else if ((await readFile(target, "utf8")) !== serialized)
  throw Error(
    "API specification is stale. Review contract changes, then run npm run api:spec:write.",
  );
console.log(
  `API specification verified: ${operations.length} operations, ${Object.keys(schemas).length} schemas.`,
);
