import { randomUUID } from "node:crypto";
import { BackendError, type BackendConfig } from "./environment";
export function privateJSON(
  value: unknown,
  status = 200,
  extra: Record<string, string> = {},
) {
  return Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
      Vary: "Cookie",
      ...extra,
    },
  });
}
export function apiError(error: unknown) {
  if (error instanceof BackendError)
    return privateJSON(
      { error: error.message, code: error.code },
      error.status,
    );
  const requestId = randomUUID();
  console.error("Backend request failed", { requestId });
  return privateJSON(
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
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new BackendError("Expected a JSON request.", 415, "INVALID_REQUEST");
  if (Number(request.headers.get("content-length")) > max)
    throw new BackendError("Request is too large.", 413, "INVALID_REQUEST");
  const reader = request.body?.getReader();
  if (!reader)
    throw new BackendError("Missing request.", 400, "INVALID_REQUEST");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > max) {
        await reader.cancel();
        throw new BackendError("Request is too large.", 413, "INVALID_REQUEST");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new BackendError("Invalid JSON.", 400, "INVALID_REQUEST");
  }
}
