import { requestJSON } from "@/lib/browser/http.js";

export async function adminAPI<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
  timeoutMs = path.endsWith("/prepare/") ? 180000 : 30000,
  maxBytes = 1024 * 1024,
): Promise<T> {
  const scope = {
    fetch: window.fetch.bind(window),
    signal: signal || new AbortController().signal,
    disposed: false,
  };
  try {
    return await requestJSON(
      scope,
      path,
      {
        method,
        ...(body === undefined
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }),
      },
      {
        timeoutMs,
        maxBytes,
        message: "The request could not be completed. Please try again.",
      },
    );
  } catch (error) {
    if (
      (error as { status?: number }).status === 401 &&
      path.startsWith("/api/admin/")
    )
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/admin/login/");
    throw error;
  }
}
/** Whether a failed request may succeed when sent again unchanged. */
export function retryable(error: unknown) {
  if ((error as { name?: string }).name === "AbortError") return false;
  const status = (error as { status?: number }).status;
  return !status || status === 408 || status === 429 || status >= 500;
}
export const errorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
