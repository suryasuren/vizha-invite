// Public codes are stable contracts. Provider diagnostics never become codes.
export const errorCodes = Object.freeze({
  UNAVAILABLE: [503],
  SCHEMA_MISMATCH: [503],
  INVALID_REQUEST: [400, 413, 415],
  INVALID_QUERY: [400],
  UNSUPPORTED_API_VERSION: [400],
  NOT_ACCEPTABLE: [406],
  INVALID_ORIGIN: [403],
  UNAUTHENTICATED: [401],
  ADMIN_REQUIRED: [403],
  TEMPLATE_PREPARATION: [422],
  PROFILE_REQUIRED: [403],
  INVALID_PROFILE: [400],
  INVALID_EMAIL: [400],
  INVALID_OTP: [400],
  STAGING_RECIPIENT: [403],
  EMAIL_TEST_RECIPIENT: [503],
  EMAIL_UNAVAILABLE: [500, 503],
  AUTH_FAILED: [400, 401, 403, 422, 500, 503],
  INVALID_CART: [400, 409],
  CART_FULL: [400],
  CART_CONFLICT: [409],
  NOT_FOUND: [404],
  REQUEST_TIMEOUT: [408],
  CONFLICT: [409],
  RATE_LIMITED: [429],
  PROVIDER_UNAVAILABLE: [502],
});
for (const statuses of Object.values(errorCodes)) Object.freeze(statuses);

export function isErrorCodeForStatus(code, status) {
  return (
    typeof code === "string" &&
    Object.hasOwn(errorCodes, code) &&
    errorCodes[code].includes(status)
  );
}

export function statusErrorCode(status) {
  return (
    {
      400: "INVALID_REQUEST",
      401: "UNAUTHENTICATED",
      403: "INVALID_ORIGIN",
      404: "NOT_FOUND",
      408: "REQUEST_TIMEOUT",
      409: "CONFLICT",
      413: "INVALID_REQUEST",
      415: "INVALID_REQUEST",
      429: "RATE_LIMITED",
      502: "PROVIDER_UNAVAILABLE",
    }[status] || "UNAVAILABLE"
  );
}

export function authErrorCode(code, status) {
  if (status === 429) return "RATE_LIMITED";
  if (status === 400 && ["INVALID_OTP", "OTP_EXPIRED"].includes(code))
    return "INVALID_OTP";
  if (isErrorCodeForStatus(code, status)) return code;
  return "AUTH_FAILED";
}
