import { readResponseBytes, decodeResponseText } from "./response-body.js";
import { createRequestQueue } from "./request-queue.js";

export default function initialize(scope, services) {
  const pending = new Map();
  const acquire = createRequestQueue();
  const limits = {
    json: 4 * 1024 * 1024,
    text: 2 * 1024 * 1024,
    blob: 16 * 1024 * 1024,
  };
  function read(url, type, timeoutMs = 15000) {
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000)
      return Promise.reject(new TypeError("Invalid download timeout."));
    const key = `${type}:${timeoutMs}:${url}`;
    if (pending.has(key)) return pending.get(key);
    const controller = new AbortController();
    const signal = AbortSignal.any(
      [controller.signal, scope.signal].filter(Boolean),
    );
    // The deadline includes queueing and body consumption, not just headers.
    const timer = setTimeout(
      () =>
        controller.abort(
          new DOMException("Download timed out", "TimeoutError"),
        ),
      timeoutMs,
    );
    const request = (async () => {
      let release;
      let response;
      try {
        release = await acquire(signal);
        signal.throwIfAborted();
        if (scope.disposed) throw new DOMException("Page closed", "AbortError");
        response = await scope.fetch(url, {
          signal,
          credentials: "same-origin",
          redirect: "error",
        });
        if (!response.ok)
          throw new Error(
            "The requested resource could not be loaded. Try again.",
          );
        const bytes = await readResponseBytes(response, limits[type], signal);
        if (type === "blob")
          return new Blob([bytes], {
            type:
              response.headers.get("content-type") ||
              "application/octet-stream",
          });
        const text = decodeResponseText(bytes);
        if (type === "text") return text;
        if (
          response.headers
            .get("content-type")
            ?.split(";")[0]
            .trim()
            .toLowerCase() !== "application/json"
        )
          throw new Error("Invalid response media type.");
        return JSON.parse(text);
      } catch (error) {
        signal.throwIfAborted();
        if (error.name === "AbortError" || error.code === "CLIENT_BUSY")
          throw error;
        throw new Error(
          "The requested resource could not be loaded. Try again.",
        );
      } finally {
        void response?.body?.cancel().catch(() => {});
        clearTimeout(timer);
        release?.();
        pending.delete(key);
      }
    })();
    pending.set(key, request);
    return request;
  }
  services.VizhaNetwork = {
    json: (url, timeout) => read(url, "json", timeout),
    text: (url, timeout) => read(url, "text", timeout),
    blob: (url, timeout) => read(url, "blob", timeout),
  };
}
