import { operations } from "../api/operations.mjs";
import { validateAPIResponse } from "../../src/lib/browser/api-contracts.generated.js";
import { responseSchemas } from "../../src/server/api/contracts.js";
import { hostedOrigin } from "./hosted-edge-probes.mjs";

/** Negative writes omit Origin and credentials as a second guard against mutations. */
export async function probeHostedClientContracts(origin, request = fetch) {
  const base = hostedOrigin(origin);
  const checks = [];
  for (const [path, method] of operations) {
    const pathname =
      "/api" +
      path
        .replace("{id}", "acceptance-nonexistent-item")
        .replace("{part}", "0");
    for (const [label, headers, expected, code] of [
      [
        "unsupported version",
        { Accept: "application/json", "X-API-Version": "2" },
        400,
        "UNSUPPORTED_API_VERSION",
      ],
      [
        "excluded JSON",
        { Accept: "application/json;q=0, */*;q=1" },
        406,
        "NOT_ACCEPTABLE",
      ],
    ]) {
      const entry = { path: pathname, method, scenario: label, status: "FAIL" };
      try {
        const response = await request(new URL(pathname, base), {
          method: method.toUpperCase(),
          redirect: "error",
          credentials: "omit",
          headers: {
            ...headers,
            "X-Request-ID": "spoofed-client-value",
            "Content-Type": "application/json",
          },
          ...(method === "get" ? {} : { body: "{}" }),
          signal: AbortSignal.timeout(15000),
        });
        const body = await response.json();
        entry.httpStatus = response.status;
        const vary = (response.headers.get("vary") || "").toLowerCase();
        if (
          response.status === expected &&
          body.code === code &&
          responseSchemas.error.safeParse(body).success &&
          response.headers.get("x-api-version") === "1" &&
          /^[a-f0-9-]{36}$/i.test(response.headers.get("x-request-id") || "") &&
          /no-store/.test(response.headers.get("cache-control") || "") &&
          vary.includes("accept") &&
          vary.includes("x-api-version")
        )
          entry.status = "PASS";
      } catch (error) {
        entry.failure = error.name;
      }
      checks.push(entry);
    }
  }
  for (const path of [
    "/api/session/",
    "/api/catalogue/",
    "/api/storefront/catalogue/",
    "/api/payments/config/",
  ]) {
    for (const version of [null, "1"]) {
      const entry = {
        path,
        scenario: version
          ? "explicit version 1"
          : "legacy client without version header",
        status: "FAIL",
      };
      try {
        const response = await request(new URL(path, base), {
          headers: {
            Accept: "application/json",
            ...(version ? { "X-API-Version": version } : {}),
          },
          redirect: "error",
          credentials: "omit",
          signal: AbortSignal.timeout(15000),
        });
        const data = await response.json();
        if (response.status === 200 && validateAPIResponse(path, "GET", data))
          entry.status = "PASS";
      } catch (error) {
        entry.failure = error.name;
      }
      checks.push(entry);
    }
  }
  return {
    status: checks.every((check) => check.status === "PASS") ? "PASS" : "FAIL",
    checkedAt: new Date().toISOString(),
    origin: base.origin,
    scope: `${checks.length} hosted checks: negative negotiation requests across all ${operations.length} operations; legacy and version-1 public reads validated by the generated browser contracts. No cookies, email delivery or payment calls.`,
    checks,
  };
}
