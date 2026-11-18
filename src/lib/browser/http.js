const retryable = new Set([429, 502, 503, 504]);

// RFC 9110 requires recipients to accept all three HTTP-date formats in UTC.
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
  // Use the response clock so a fast device clock cannot shorten the minimum.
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

async function boundedJSON(response, maxBytes, signal) {
  const reader = response.body?.getReader();
  if (!reader) throw Error("Invalid response.");
  const chunks = [];
  let size = 0;
  const abort = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", abort, { once: true });
  try {
    signal.throwIfAborted();
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw Error("Response exceeds its limit.");
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } finally {
    signal.removeEventListener("abort", abort);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** First-party JSON transport. Mutation attempts are never replayed automatically. */
export async function requestJSON(scope, path, init = {}, policy = {}) {
  if (
    typeof path !== "string" ||
    !path.startsWith("/api/") ||
    path.includes("\\")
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
    timeoutMs > 30000 ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    maxBytes > 32 * 1024 * 1024 ||
    !Number.isSafeInteger(retries) ||
    retries < 0 ||
    retries > 2
  )
    throw new TypeError("Invalid HTTP request policy.");
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  const deploymentId = globalThis.document?.documentElement?.dataset?.dplId;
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
  try {
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      if (scope.disposed) throw new DOMException("Page closed", "AbortError");
      let response;
      try {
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
        data = await boundedJSON(response, maxBytes, signal);
        if (!data || typeof data !== "object" || Array.isArray(data))
          throw Error("Invalid response envelope.");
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
  } finally {
    clearTimeout(timer);
  }
}
