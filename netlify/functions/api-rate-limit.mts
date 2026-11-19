import { contractJSON } from "../../src/server/api/contracts.js";
import { observedNative } from "../../src/server/operations/native";

export default observedNative("ingress.rate", (request: Request) => {
  const response = contractJSON(
    "error",
    {
      code: "RATE_LIMITED",
      error: "Too many requests. Please wait and try again.",
    },
    429,
    { "Retry-After": "60" },
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
});

export const config = { path: "/_api/rate-limit/" };
