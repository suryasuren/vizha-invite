import { responseSchemas } from "../../src/server/api/contracts.js";

const routes = [
  ["/api/health/", "health", 200, true],
  ["/api/session/", "session", 200, true],
  ["/api/payments/config/", "paymentConfig", 200, true],
  ["/api/catalogue/", "catalogue", 200, false],
  ["/api/storefront/catalogue/", "storefront", 200, false],
  ["/api/cart/", "error", 401, true],
  ["/api/orders/", "error", 401, true],
];

export function hostedOrigin(origin) {
  const url = new URL(origin);
  if (
    url.protocol !== "https:" ||
    url.origin + "/" !== url.href ||
    url.username ||
    url.password
  )
    throw new Error("Supply only the deployed HTTPS origin.");
  return url;
}

export async function probeHostedEdge(origin, request = fetch) {
  const url = hostedOrigin(origin);
  const checks = [];
  for (const [path, schema, expectedStatus, privateResponse] of routes) {
    const entry = { path, status: "FAIL", failures: [] };
    try {
      const response = await request(new URL(path, url), {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: { Accept: "application/json" },
      });
      entry.httpStatus = response.status;
      entry.tlsCertificate =
        "HTTPS using the request client's default TLS trust";
      const jsonResponse = /^application\/json(?:;|$)/i.test(
        response.headers.get("content-type") || "",
      );
      let body;
      if (jsonResponse) body = await response.json();
      else {
        await response.body?.cancel();
        entry.failures.push(
          "Expected JSON; a hosting access gate or intermediary may have answered",
        );
      }
      if (response.status !== expectedStatus)
        entry.failures.push(`Expected HTTP ${expectedStatus}`);
      if (!responseSchemas[schema].safeParse(body).success)
        entry.failures.push("Current response contract mismatch");
      if (!/^[a-f0-9-]{36}$/i.test(response.headers.get("x-request-id") || ""))
        entry.failures.push("Current release correlation header missing");
      if (
        privateResponse &&
        !/no-store/.test(response.headers.get("cache-control") || "")
      )
        entry.failures.push("Private no-store cache policy missing");
      if (response.headers.get("x-content-type-options") !== "nosniff")
        entry.failures.push("nosniff missing");
      if (
        !/max-age=[1-9]\d*/i.test(
          response.headers.get("strict-transport-security") || "",
        )
      )
        entry.failures.push("HSTS missing");
      if (schema === "session" && body?.user !== null)
        entry.failures.push("Anonymous session unexpectedly authenticated");
      entry.status = entry.failures.length ? "FAIL" : "PASS";
    } catch (error) {
      entry.failures.push(error.name);
    }
    checks.push(entry);
  }
  for (const [path, , expectedStatus] of routes) {
    for (const method of ["HEAD", "OPTIONS"]) {
      const entry = { path, method, status: "FAIL", failures: [] };
      try {
        const response = await request(new URL(path, url), {
          method,
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        });
        entry.httpStatus = response.status;
        const expected = method === "OPTIONS" ? 204 : expectedStatus;
        if (response.status !== expected)
          entry.failures.push(`Expected HTTP ${expected}`);
        if ((await response.arrayBuffer()).byteLength !== 0)
          entry.failures.push("Expected an empty response body");
        if (
          method === "OPTIONS" &&
          !response.headers.get("allow")?.split(/,\s*/).includes("GET")
        )
          entry.failures.push("Allow header does not advertise GET");
        entry.status = entry.failures.length ? "FAIL" : "PASS";
      } catch (error) {
        entry.failures.push(error.name);
      }
      checks.push(entry);
    }
  }
  return {
    status: checks.every((row) => row.status === "PASS") ? "PASS" : "FAIL",
    origin: url.origin,
    checkedAt: new Date().toISOString(),
    scope:
      "Application-guest GET/HEAD/OPTIONS contract and edge probes; deployment identity requires separate hosting evidence. No business-data mutation requests or provider actions; normal rate counters may update.",
    checks,
  };
}
