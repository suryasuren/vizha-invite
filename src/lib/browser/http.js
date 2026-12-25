import { readResponseBytes, decodeResponseText } from "./response-body.js";
import { validateAPIResponse } from "./api-contracts.generated.js";

const retryable = new Set([429, 502, 503, 504]);

function httpDate(value, now) {
  if (typeof value !== "string") return null;
  let parts =
    /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\d{2}) ([A-Z][a-z]{2}) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/.exec(
      value.trim(),
    );
  let shortYear = false;
  if (!parts) {
    parts =
      /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d{2})-([A-Z][a-z]{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2}) GMT$/.exec(
        value.trim(),
      );
    shortYear = Boolean(parts);
  }
  if (!parts) {
    const legacy =
      /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) ([A-Z][a-z]{2}) ( \d|\d{2}) (\d{2}):(\d{2}):(\d{2}) (\d{4})$/.exec(
        value.trim(),
      );
    if (!legacy) return null;
    parts = [legacy[0], legacy[2], legacy[1], legacy[6], ...legacy.slice(3, 6)];
  }
  const [, day, month, year, hour, minute, second] = parts;
  const monthIndex = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec"
    .split(" ")
    .indexOf(month);
  if (monthIndex < 0 || +hour > 23 || +minute > 59 || +second > 60) return null;
  const date = new Date(0);
  date.setUTCFullYear(
    +year +
      (shortYear ? Math.floor(new Date(now).getUTCFullYear() / 100) * 100 : 0),
    monthIndex,
    +day,
  );
  date.setUTCHours(+hour, +minute, Math.min(+second, 59), 0);
  if (shortYear) {
    const limit = new Date(now);
    limit.setUTCFullYear(limit.getUTCFullYear() + 50);
    if (date > limit) date.setUTCFullYear(date.getUTCFullYear() - 100);
  }
  if (date.getUTCMonth() !== monthIndex || date.getUTCDate() !== +day)
    return null;
  return date.getTime() + (+second === 60 ? 1000 : 0);
}

export function retryAfterMilliseconds(value, now = Date.now(), serverDate) {
  if (typeof value !== "string" || !value.trim()) return null;
  if (/^\d+$/.test(value.trim())) {
    const milliseconds = Number(value.trim()) * 1000;
    return Number.isSafeInteger(milliseconds) ? milliseconds : null;
  }
  const reference = httpDate(serverDate, now) ?? now;
  const time = httpDate(value, reference);
  return time === null ? null : Math.max(0, time - reference);
}

export function retryDelay(attempt, retryAfter, random = Math.random) {
  const jitter = Math.floor(
    Math.max(0, Math.min(1, random())) * Math.min(2000, 250 * 2 ** attempt),
  );
  return Math.max(0, retryAfter || 0) + jitter;
}

function wait(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const cancel = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, milliseconds);
    signal.addEventListener("abort", cancel, { once: true });
  });
}

// Admin requests that legitimately take longer than an ordinary one: PSD
// preparation, upload parts on a slow connection (storage may take up to a
// minute), the translation review (a large template document, or a
// language saved with its card image) and publishing with languages.
function longestWait(method, path) {
  if (method === "POST" && path === "/api/admin/videos/") return 90000;
  const template = "^/api/admin/templates/[a-f0-9-]{36}/";
  const is = (pattern) => new RegExp(template + pattern + "$").test(path);
  if (method === "POST" && is("complete/")) return 245000;
  if (method === "POST" && is("prepare/")) return 180000;
  if (method === "PUT" && is("chunks/(?:0|[1-9][0-9]{0,2})/")) return 90000;
  if (method !== "POST" && is("translations/")) return 120000;
  if (method === "POST" && is("publish/")) return 120000;
  return 30000;
}
export async function requestJSON(scope, path, init = {}, policy = {}) {
  if (
    typeof path !== "string" ||
    !path.startsWith("/api/") ||
    path.includes("\\") ||
    /[\x00-\x20#]/.test(path) ||
    !new URL(path, "https://first-party.invalid").pathname.startsWith("/api/")
  )
    throw new TypeError("Expected a first-party API path.");
  const {
    timeoutMs = 15000,
    maxBytes = 8 * 1024 * 1024,
    retries = 1,
    message = "Please try again shortly.",
  } = policy;
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > longestWait((init.method || "GET").toUpperCase(), path) ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    maxBytes > 32 * 1024 * 1024 ||
    !Number.isSafeInteger(retries) ||
    retries < 0 ||
    retries > 2
  )
    throw new TypeError("Invalid HTTP request policy.");
  const validateResponse = path.startsWith("/api/admin/")
    ? (await import("./admin-api-contracts.generated.js")).validateAPIResponse
    : validateAPIResponse;
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  const deploymentId = process.env.NEXT_DEPLOYMENT_ID;
  headers.set("Accept", "application/json");
  headers.set("X-API-Version", "1");
  if (deploymentId) headers.set("x-deployment-id", deploymentId);
  const maximumRetries = method === "GET" ? retries : 0;
  const controller = new AbortController();
  const signal = AbortSignal.any(
    [controller.signal, init.signal, scope.signal].filter(Boolean),
  );
  const deadline = performance.now() + timeoutMs;
  const timer = setTimeout(
    () =>
      controller.abort(new DOMException("Request timed out", "TimeoutError")),
    timeoutMs,
  );
  let receivedResponse;
  let attempted = false;
  try {
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      if (scope.disposed) throw new DOMException("Page closed", "AbortError");
      receivedResponse = undefined;
      let response;
      try {
        attempted = true;
        response = await scope.fetch(path, {
          ...init,
          method,
          headers,
          cache: "no-store",
          credentials: "same-origin",
          redirect: "error",
          signal,
        });
      } catch (error) {
        signal.throwIfAborted();
        if (attempt >= maximumRetries || !(error instanceof TypeError))
          throw error;
        const delay = retryDelay(attempt, null);
        if (delay >= deadline - performance.now()) throw error;
        await wait(delay, signal);
        continue;
      }
      receivedResponse = response;
      const retryAfter = retryAfterMilliseconds(
        response.headers.get("retry-after"),
        Date.now(),
        response.headers.get("date"),
      );
      if (retryable.has(response.status) && attempt < maximumRetries) {
        const delay = retryDelay(attempt, retryAfter);
        if (delay < deadline - performance.now()) {
          void response.body?.cancel().catch(() => {});
          await wait(delay, signal);
          continue;
        }
      }
      let data;
      try {
        if (
          response.headers
            .get("content-type")
            ?.split(";")[0]
            .trim()
            .toLowerCase() !== "application/json"
        )
          throw Error("Invalid response media type.");
        data = JSON.parse(
          decodeResponseText(
            await readResponseBytes(response, maxBytes, signal),
          ),
        );
        if (!data || typeof data !== "object" || Array.isArray(data))
          throw Error("Invalid response envelope.");
        if (
          response.ok &&
          (!validateResponse(path, method, data) ||
            (response.headers.has("x-api-version") &&
              response.headers.get("x-api-version") !== "1"))
        )
          throw Error("Incompatible API response.");
      } catch {
        signal.throwIfAborted();
        void response.body?.cancel().catch(() => {});
        const failure = new Error(message);
        failure.status = response.status;
        failure.code = "INVALID_RESPONSE";
        failure.retryAfter =
          retryAfter === null ? undefined : Math.ceil(retryAfter / 1000);
        throw failure;
      }
      if (!response.ok) {
        const failure = new Error(
          typeof data.error === "string" && data.error.length <= 1000
            ? data.error
            : message,
        );
        failure.status = response.status;
        failure.code =
          typeof data.code === "string" && /^[A-Z_]{1,64}$/.test(data.code)
            ? data.code
            : "HTTP_ERROR";
        failure.retryAfter =
          retryAfter === null ? undefined : Math.ceil(retryAfter / 1000);
        const id = response.headers.get("x-request-id");
        if (id && /^[a-f0-9-]{36}$/i.test(id)) failure.requestId = id;
        throw failure;
      }
      return data;
    }
  } catch (error) {
    const reason = signal.aborted ? signal.reason : error;
    const failure = new Error(
      reason?.name === "AbortError"
        ? "Request cancelled."
        : reason?.name === "TimeoutError"
          ? "The request timed out. Please try again."
          : error?.status
            ? error.message
            : message,
    );
    failure.name = controller.signal.aborted
      ? "TimeoutError"
      : signal.aborted
        ? "AbortError"
        : ["AbortError", "TimeoutError"].includes(reason?.name)
          ? reason.name
          : "Error";
    failure.kind =
      failure.name === "TimeoutError"
        ? "timeout"
        : failure.name === "AbortError"
          ? "cancelled"
          : error?.code === "INVALID_RESPONSE"
            ? "invalid-response"
            : error?.status
              ? "http"
              : "network";
    failure.code =
      failure.kind === "timeout"
        ? "CLIENT_TIMEOUT"
        : failure.kind === "cancelled"
          ? "CLIENT_CANCELLED"
          : error?.code || "NETWORK_ERROR";
    if (error?.status) failure.status = error.status;
    if (error?.retryAfter !== undefined) failure.retryAfter = error.retryAfter;
    const id = receivedResponse?.headers.get("x-request-id");
    if (
      id &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
    )
      failure.requestId = id;
    failure.uncertain =
      attempted &&
      !["GET", "HEAD"].includes(method) &&
      (failure.kind !== "http" ||
        failure.status >= 500 ||
        failure.status === 408);
    throw failure;
  } finally {
    clearTimeout(timer);
  }
}
