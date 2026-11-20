import { contractJSON } from "./api/contracts.js";
import { reportFailure } from "./observability.js";
import { BackendError, type BackendConfig } from "./environment";
import {
  readRequestBody,
  RequestBodyError,
  decodeJSONBody,
} from "./request-body.js";
export function apiError(error: unknown) {
  if (error instanceof BackendError)
    return contractJSON(
      "error",
      { error: error.message, code: error.code },
      error.status,
      error.retryAfter ? { "Retry-After": String(error.retryAfter) } : {},
    );
  const requestId = reportFailure(error);
  return contractJSON(
    "error",
    {
      error: "This service is temporarily unavailable. Please try again.",
      code: "UNAVAILABLE",
      requestId,
    },
    503,
  );
}
export function requireOrigin(request: Request, config: BackendConfig) {
  if (
    request.headers.get("origin") !== config.origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    throw new BackendError(
      "Please open this action from the website.",
      403,
      "INVALID_ORIGIN",
    );
}
export async function readJSON(
  request: Request,
  max = 16384,
): Promise<unknown> {
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    throw new BackendError("Expected a JSON request.", 415, "INVALID_REQUEST");
  let body: Buffer;
  try {
    body = await readRequestBody(request, max);
  } catch (error) {
    if (error instanceof RequestBodyError)
      throw new BackendError(
        error.message,
        error.status,
        error.status === 408 ? "REQUEST_TIMEOUT" : "INVALID_REQUEST",
      );
    throw error;
  }
  try {
    return decodeJSONBody(body);
  } catch {
    throw new BackendError("Invalid JSON.", 400, "INVALID_REQUEST");
  }
}
