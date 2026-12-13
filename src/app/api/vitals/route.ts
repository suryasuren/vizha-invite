import { contractJSON, requestSchemas } from "@/server/api/contracts";
// The base wrapper logs to the console only. The Next wrapper also stores
// each request in operations storage, which is not worth doing per page view.
import { observed } from "@/server/observability";
import { backendConfig, BackendError } from "@/server/environment";
import { apiError, readJSON, requireOrigin } from "@/server/http";
import { trustedClientAddress } from "@/server/request-limits";
import { logReading, readingLimiter } from "@/server/web-vitals";
export const runtime = "nodejs";
const admit = readingLimiter();
export const POST = observed("web_vitals.record", async (request: Request) => {
  try {
    const config = backendConfig();
    requireOrigin(request, config);
    const reading = requestSchemas.webVitals.safeParse(await readJSON(request));
    if (!reading.success)
      throw new BackendError(
        "Invalid performance reading.",
        400,
        "INVALID_REQUEST",
      );
    if (!admit(trustedClientAddress(request, config.local)))
      throw new BackendError(
        "Too many requests. Please wait and try again.",
        429,
        "RATE_LIMITED",
        60,
      );
    logReading(reading.data);
    return contractJSON("webVitals", { accepted: true });
  } catch (error) {
    return apiError(error);
  }
});
