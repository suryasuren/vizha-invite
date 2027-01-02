import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import {
  requestSchemas,
  responseSchemas,
} from "../../src/server/api/contracts.js";
import { errorCodes } from "../../src/server/api/errors.js";

const privateCache = "no-store, private";
import { operations } from "./operations.mjs";
const schemas = {};
function addSchema(name, schema, io) {
  const generated = z.toJSONSchema(schema, { io });
  delete generated.$schema;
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
  const parameters = [
    {
      name: "X-API-Version",
      in: "header",
      required: false,
      schema: { type: "string", enum: ["1"] },
      description:
        "Omit for compatibility version 1. Unsupported explicit versions are rejected before any business operation.",
    },
  ];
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
  if (path.includes("{part}"))
    parameters.push({
      name: "part",
      in: "path",
      required: true,
      schema: {
        type: "integer",
        minimum: 0,
        maximum: path.startsWith("/admin/") ? 599 : 9,
      },
    });
  if (["catalogue", "storefront", "orders"].includes(operationId))
    parameters.push({
      name: "page",
      in: "query",
      schema: { type: "integer", minimum: 1, maximum: 10000, default: 1 },
      description:
        "Single decimal value only; no leading zero, sign, whitespace or duplicate parameter. Fixed page size: 50 catalogue, 20 orders. hasMore uses one lookahead row. Stable ordering within a read; offset pages can shift under concurrent changes.",
    });
  if (operationId === "orders")
    parameters.push(
      {
        name: "q",
        in: "query",
        schema: { type: "string", maxLength: 100 },
        description:
          "Case-insensitive literal substring of the order ID or any purchased design name. Counts cover all matching pages before status filtering.",
      },
      {
        name: "status",
        in: "query",
        schema: {
          type: "string",
          enum: ["all", "paid", "failed", "cancelled"],
          default: "all",
        },
        description:
          "Filter by recorded order status. Duplicate parameters are rejected.",
      },
    );
  if (operationId === "catalogue")
    parameters.push({
      name: "category",
      in: "query",
      schema: { type: "string", pattern: "^[a-z][a-z0-9-]{1,79}$" },
      description:
        "One active category slug; unknown valid slug returns an empty page.",
    });
  if (operationId === "adminVideos")
    parameters.push({
      name: "page",
      in: "query",
      schema: { type: "integer", minimum: 1, maximum: 10000, default: 1 },
      description:
        "Up to 20 video templates per page, ordered by last update. Duplicate parameters are rejected.",
    });
  if (operationId === "adminTemplates")
    parameters.push(
      {
        name: "page",
        in: "query",
        schema: { type: "integer", minimum: 1, maximum: 10000, default: 1 },
        description:
          "20 completed PSD sources per page, plus hasMore. Duplicate parameters are rejected.",
      },
      {
        name: "q",
        in: "query",
        schema: { type: "string", maxLength: 100 },
        description:
          "Case-insensitive literal substring of the template name or product code.",
      },
      {
        name: "category",
        in: "query",
        schema: { type: "string", format: "uuid" },
        description:
          "Optional category ID; omit or use an empty value for all categories.",
      },
      {
        name: "status",
        in: "query",
        schema: {
          type: "string",
          enum: ["", "draft", "ready", "published", "archived"],
        },
        description:
          "Optional review status; omit or use an empty value for all. counts in the response cover every status for the same search and category.",
      },
    );
  if (operationId === "storefront")
    parameters.push(
      {
        name: "summary",
        in: "query",
        schema: { type: "boolean", default: false },
        description:
          "Explicit true returns metadata with a null templateDocument; legacy requests retain full documents. Exactly one true/false value.",
      },
      {
        name: "design",
        in: "query",
        schema: { type: "integer", minimum: 1, maximum: 2147483647 },
        description:
          "Fetch one editor design and its current document. Requires page 1 and cannot combine with summary=true. Unknown designs return an empty result. Availability is still checked at purchase.",
      },
    );
  if (auth === "resend-webhook")
    for (const name of ["svix-id", "svix-timestamp"])
      parameters.push({
        name,
        in: "header",
        required: true,
        schema: { type: "string" },
      });
  if (auth === "webhook")
    parameters.push({
      name: "x-razorpay-event-id",
      in: "header",
      required: true,
      schema: { type: "string", pattern: "^[A-Za-z0-9_-]{1,100}$" },
    });
  const headers = {
    "X-API-Version": { schema: { type: "string", enum: ["1"] } },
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
      400, 401, 403, 404, 406, 408, 409, 413, 415, 429, 500, 502, 503,
    ]) {
      errorResponses[`Error${status}`] ||= {
        description:
          status === 429
            ? "Wait Retry-After seconds before another attempt."
            : "See error.code; failed mutations must not be blindly replayed.",
        headers: {
          "X-API-Version": headers["X-API-Version"],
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
  for (const status of [400, 406]) {
    if (!responses[status])
      responses[status] = {
        description:
          status === 400
            ? "Unsupported explicit API version."
            : "Accept excludes application/json.",
        headers,
        content: content("errorResponse"),
      };
  }
  const bodyBytes =
    auth === "resend-webhook"
      ? 65536
      : input === "adminVideoChange"
        ? 4195328
        : input === "adminTemplateChunk"
          ? 701000
          : operationId === "putPhotoChunk"
            ? 700000
            : [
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
      auth === "resend-webhook"
        ? [{ resendSignature: [] }]
        : auth === "webhook"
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
    "x-idempotency-policy": replay,
    "x-body-limit-bytes": input ? bodyBytes : 0,
    "x-timeout-policy":
      auth === "resend-webhook"
        ? "Request body deadline 15 seconds. PostgreSQL connection timeout 5 seconds and statement timeout 15 seconds."
        : path.startsWith("/admin/")
          ? "Browser deadlines are 30s by default, 90s for chunk uploads, 245s for source verification, 180s for preparation and up to 120s for translations and publishing. Private storage calls have a 60s deadline. Upload completion is atomic and idempotent."
          : path.startsWith("/photo-uploads/")
            ? "Browser request deadline 30 seconds. Request body 15 seconds; PostgreSQL connection 5 seconds and statement 15 seconds; each R2 call 10 seconds and all R2 work per invocation 25 seconds including response bodies. A failed write is reconciled from upload status before the user resumes; no blind automatic mutation replay."
            : "After invocation: request body 15 seconds; PostgreSQL connection 5 seconds and statement 15 seconds; Razorpay headers+body 12 seconds. Platform rejections may be non-JSON. Browser API calls have a separate 15-second deadline; uncertain writes require state reconciliation before retry.",
    "x-production-checkout": path.startsWith("/payments/")
      ? "Disabled until production payment and delivery release acceptance."
      : undefined,
  };
}
// The public transliteration handler has its own suggestions response even on
// errors. Document that wire format without adding it to the admin client.
addSchema(
  "transliterateRequest",
  z.object({
    word: z
      .string()
      .max(40)
      .regex(/^[a-zA-Z]+(?:['-][a-zA-Z]+)*$/),
    language: z.enum(["ta", "hi", "te", "kn", "ml"]),
  }),
  "input",
);
addSchema(
  "transliterateResponse",
  z.strictObject({
    suggestions: z.array(z.string()).max(5),
  }),
  "output",
);
paths["/api/transliterate/"] = {
  post: {
    operationId: "transliterate",
    summary: "Suggest transliterations for a single word",
    security: [],
    requestBody: { required: true, content: content("transliterateRequest") },
    responses: Object.fromEntries(
      Object.entries({
        200: "Up to five suggestions.",
        400: "Invalid word or language.",
        403: "Cross-site request.",
        503: "Suggestions unavailable.",
      }).map(([status, description]) => [
        status,
        { description, content: content("transliterateResponse") },
      ]),
    ),
    "x-auth-policy": "Public. Cross-site browser requests are rejected.",
    "x-rate-policy": "No route-specific limit.",
    "x-idempotency-policy": "Read only.",
    "x-timeout-policy": "No handler-specific deadline.",
  },
};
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
      resendSignature: {
        type: "apiKey",
        in: "header",
        name: "svix-signature",
        description:
          "Resend signature over the event ID, signing timestamp and exact raw body.",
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
  `API specification verified: ${Object.values(paths).reduce((total, path) => total + Object.keys(path).length, 0)} operations, ${Object.keys(schemas).length} schemas.`,
);
