import { responseSchemas } from "../../src/server/api/contracts.js";
import { hostedOrigin } from "./hosted-edge-probes.mjs";

export async function probeHostedRejections(origin, request = fetch) {
  const url = hostedOrigin(origin);

  const checks = [];
  const cases = [
    ...[
      "health",
      "session",
      "payments/config",
      "catalogue",
      "storefront/catalogue",
      "cart",
      "orders",
    ].map((path) => ({
      name: `Unsupported PATCH: ${path}`,
      path: `/api/${path}/`,
      method: "PATCH",
      status: 405,
    })),
    {
      name: "Invalid pagination",
      path: "/api/catalogue/?page=0",
      status: 400,
      code: "INVALID_QUERY",
    },
    {
      name: "Duplicate pagination",
      path: "/api/catalogue/?page=1&page=2",
      status: 400,
      code: "INVALID_QUERY",
    },
    {
      name: "Disabled authentication endpoint",
      path: "/api/auth/get-session/",
      status: 404,
      code: "NOT_FOUND",
    },
    {
      name: "Invalid email rejected before delivery",
      path: "/api/auth/email-otp/send-verification-otp/",
      method: "POST",
      body: JSON.stringify({ email: "invalid" }),
      status: 400,
      code: "INVALID_EMAIL",
    },
    {
      name: "Malformed JSON rejected before sign-in",
      body: "{",
      status: 400,
      code: "INVALID_REQUEST",
    },
    {
      name: "Corrupt UTF-8 rejected before sign-in",
      body: new Uint8Array([0xc3, 0x28]),
      status: 400,
      code: "INVALID_REQUEST",
    },
    {
      name: "Unsupported content type rejected before sign-in",
      contentType: "text/plain",
      body: "{}",
      status: 415,
      code: "INVALID_REQUEST",
    },
    {
      name: "Oversized body rejected before sign-in",
      body: JSON.stringify({ padding: "x".repeat(16384) }),
      status: 413,
      code: "INVALID_REQUEST",
    },
  ];

  for (const scenario of cases) {
    const method = scenario.method || (scenario.body ? "POST" : "GET");
    const path = scenario.path || "/api/auth/sign-in/email-otp/";
    const entry = {
      name: scenario.name,
      path,
      method,
      status: "FAIL",
      failures: [],
    };
    try {
      const response = await request(new URL(path, url), {
        method,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: {
          Accept: "application/json",
          ...(scenario.body
            ? {
                Origin: url.origin,
                "Content-Type": scenario.contentType || "application/json",
              }
            : {}),
        },
        ...(scenario.body ? { body: scenario.body } : {}),
      });
      entry.httpStatus = response.status;
      if (response.status !== scenario.status)
        entry.failures.push(`Expected HTTP ${scenario.status}`);
      if (scenario.code) {
        const body = await response.json();
        if (!responseSchemas.error.safeParse(body).success)
          entry.failures.push("Current error contract mismatch");
        if (body.code !== scenario.code)
          entry.failures.push(`Expected error code ${scenario.code}`);
        if (!/no-store/.test(response.headers.get("cache-control") || ""))
          entry.failures.push("Private no-store policy missing");
        if (
          !/^[a-f0-9-]{36}$/i.test(response.headers.get("x-request-id") || "")
        )
          entry.failures.push("Request correlation ID missing");
      } else if ((await response.arrayBuffer()).byteLength !== 0) {
        entry.failures.push("Expected an empty unsupported-method response");
      }
      entry.status = entry.failures.length ? "FAIL" : "PASS";
    } catch (error) {
      entry.failures.push(error.name);
    }
    checks.push(entry);
  }
  return {
    status: checks.every((entry) => entry.status === "PASS") ? "PASS" : "FAIL",
    origin: url.origin,
    checkedAt: new Date().toISOString(),
    scope:
      "Application-guest rejection probes: unsupported methods and invalid inputs rejected before email delivery, sign-in or commerce effects. This does not exercise valid provider operations.",
    checks,
  };
}
