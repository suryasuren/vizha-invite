import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { ResponseContractError } from "./api/response-error.js";
import { negotiationFailure } from "./api/negotiation.js";

const requests = new AsyncLocalStorage();
const databaseCodes = new Set([
  "08000",
  "08003",
  "08006",
  "53300",
  "57P01",
  "57P02",
  "57P03",
]);
const timeoutCodes = new Set(["57014", "ETIMEDOUT", "ECONNABORTED"]);
function failureKind(error) {
  if (error instanceof ResponseContractError)
    return "response_contract_invalid";
  // Error messages, stacks, query text and arbitrary codes may contain secrets.
  let code;
  try {
    code = error instanceof Error ? error.code : undefined;
  } catch {
    return "unexpected";
  }
  if (databaseCodes.has(code) || code === "ECONNREFUSED")
    return "dependency_unavailable";
  if (timeoutCodes.has(code)) return "dependency_timeout";
  if (code === "23505") return "database_conflict";
  return "unexpected";
}
function emit(event) {
  try {
    console.log(
      JSON.stringify({ ...event, timestamp: new Date().toISOString() }),
    );
  } catch {
    // Observability must never turn a completed commerce operation into a retry.
  }
}
export function requestId() {
  return requests.getStore()?.id;
}
export function reportFailure(error) {
  const context = requests.getStore();
  const failure = failureKind(error);
  if (context) context.failure = failure;
  const id = context?.id || randomUUID();
  if (!context) emit({ event: "request.error", requestId: id, failure });
  return id;
}

/**
 * @template {unknown[]} Args
 * @param {string} operation Static operation name; never a URL or customer value.
 * @param {(...args: Args) => Response | Promise<Response>} handler
 * @param {{onComplete?: (event: unknown) => void, representation?: "json" | "download"}} [options]
 * @returns {(...args: Args) => Promise<Response>}
 */
export function observed(
  operation,
  handler,
  { onComplete = () => {}, representation = "json" } = {},
) {
  if (
    typeof operation !== "string" ||
    !/^[a-z][a-z0-9_.]{0,63}$/.test(operation)
  )
    throw new Error("Invalid operation name.");
  if (!["json", "download"].includes(representation))
    throw new Error("Invalid response representation.");
  return async (...args) => {
    const context = { id: randomUUID(), failure: undefined };
    return requests.run(context, async () => {
      const started = performance.now();
      let response;
      try {
        const rejection = negotiationFailure(args[0], representation);
        response = rejection
          ? Response.json(
              { error: rejection.error, code: rejection.code },
              {
                status: rejection.status,
                headers: {
                  "Cache-Control": "no-store, private",
                  "X-Content-Type-Options": "nosniff",
                },
              },
            )
          : await handler(...args);
        if (!(response instanceof Response))
          throw new Error("Invalid response.");
      } catch (error) {
        reportFailure(error);
        response = Response.json(
          {
            error: "This service is temporarily unavailable. Please try again.",
            code: "UNAVAILABLE",
            requestId: context.id,
          },
          {
            status: 503,
            headers: {
              "Cache-Control": "no-store, private",
              "X-Content-Type-Options": "nosniff",
            },
          },
        );
      }
      // Clone headers without consuming the body or changing Set-Cookie values.
      const headers = new Headers(response.headers);
      headers.set("X-Request-ID", context.id);
      headers.set("X-API-Version", "1");
      const vary = new Set(
        (headers.get("Vary") || "")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      );
      vary.add("Accept");
      vary.add("X-API-Version");
      headers.set("Vary", [...vary].join(", "));
      const result = new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
      const event = {
        event: "request.completed",
        timestamp: new Date().toISOString(),
        requestId: context.id,
        operation,
        status: response.status,
        durationMs: Math.max(0, Math.round(performance.now() - started)),
        outcome:
          response.status >= 500
            ? "error"
            : response.status >= 400
              ? "rejected"
              : "success",
        ...(context.failure ? { failure: context.failure } : {}),
      };
      emit(event);
      try {
        onComplete(event);
      } catch {
        /* Logging cannot change commerce outcomes. */
      }
      return result;
    });
  };
}
