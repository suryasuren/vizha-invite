import { contractJSON } from "../../src/server/api/contracts.js";
import { observed } from "../../src/server/observability.js";

export default observed("ingress.rate", (request: Request) => {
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
