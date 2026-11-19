import { responseSchemas } from "../../src/server/api/contracts.js";
import { hostedOrigin } from "./hosted-edge-probes.mjs";

/** Bounded, explicitly invoked ingress rehearsal. No valid business mutations. */
export async function probeHostedIngress(
  origin,
  request = fetch,
  { staticFixture = false } = {},
) {
  const base = hostedOrigin(origin);
  const checks = [];
  const failures = [];
  const started = performance.now();
  const call = (path, options = {}) =>
    request(new URL(path, base), {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      ...options,
    });
  const check = (name, passed) =>
    checks.push({ name, status: passed ? "PASS" : "FAIL" });
  const limited = async (name, response, head = false) => {
    check(`${name}: HTTP 429`, response.status === 429);
    check(
      `${name}: bounded Retry-After`,
      response.headers.get("retry-after") === "60",
    );
    check(
      `${name}: no-store and nosniff`,
      /no-store/.test(response.headers.get("cache-control") || "") &&
        response.headers.get("x-content-type-options") === "nosniff",
    );
    check(
      `${name}: correlation`,
      /^[a-f0-9-]{36}$/.test(response.headers.get("x-request-id") || ""),
    );
    if (head)
      check(
        `${name}: empty HEAD`,
        (await response.arrayBuffer()).byteLength === 0,
      );
    else {
      const body = await response.json();
      check(
        `${name}: safe error contract`,
        responseSchemas.error.safeParse(body).success &&
          body.code === "RATE_LIMITED",
      );
    }
  };
  const burst = {
    requests: 0,
    statuses: {},
    firstLimitedAt: null,
    durationMs: 0,
  };
  let recovery;
  try {
    const ready = await call("/api/health/");
    check(
      "Ready before burst",
      ready.status === 200 && (await ready.json()).status === "ready",
    );
    if (checks.some((c) => c.status === "FAIL"))
      throw Error("Readiness precondition failed");
    for (const method of ["GET", "HEAD", "POST"])
      await limited(
        `Stateless ${method}`,
        await call("/_api/rate-limit/", {
          method,
          ...(method === "POST" ? { body: "untrusted-acceptance-input" } : {}),
        }),
        method === "HEAD",
      );
    const began = performance.now();
    const head = async () => {
      const index = ++burst.requests;
      const response = await call(
        staticFixture
          ? "/api/__ingress_acceptance__.txt"
          : "/api/__ingress_acceptance__/",
        {
          method: "HEAD",
        },
      );
      const status = response.status;
      await response.body?.cancel();
      burst.statuses[status] = (burst.statuses[status] || 0) + 1;
      if (status === 429 && burst.firstLimitedAt === null)
        burst.firstLimitedAt = index;
      if (![staticFixture ? 200 : 404, 429].includes(status))
        throw Error("Unexpected burst response");
    };
    try {
      while (
        burst.requests < 248 &&
        burst.firstLimitedAt === null &&
        performance.now() - began < 45000
      ) {
        const batchStarted = performance.now();
        const results = await Promise.allSettled(
          Array.from({ length: 8 }, head),
        );
        const failed = results.find((result) => result.status === "rejected");
        if (failed) throw failed.reason;
        await new Promise((resolve) =>
          setTimeout(
            resolve,
            Math.max(0, 1050 - (performance.now() - batchStarted)),
          ),
        );
      }
      // Netlify documents asynchronous enforcement with up to ten seconds of lag.
      for (
        let attempt = 0;
        burst.firstLimitedAt === null && attempt < 12;
        attempt++
      ) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        await head();
      }
    } finally {
      burst.durationMs = Math.round(performance.now() - began);
    }
    check(
      "Hosted threshold enforced within bounded burst",
      burst.firstLimitedAt !== null,
    );
    if (burst.firstLimitedAt === null)
      throw Error("Ingress enforcement not observed");
    await limited(
      "Shared anonymous session quota",
      await call("/api/session/"),
    );
    await limited(
      "Shared health HEAD quota",
      await call("/api/health/", { method: "HEAD" }),
      true,
    );
    await limited(
      "Forwarded address cannot bypass quota",
      await call("/api/payments/config/", {
        headers: {
          "X-Forwarded-For": "127.0.0.1",
          "X-Nf-Client-Connection-Ip": "127.0.0.1",
        },
      }),
    );
    const waiting = performance.now();
    let response;
    do {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      response = await call("/api/health/");
      if (response.status !== 200) await response.body?.cancel();
    } while (response.status === 429 && performance.now() - waiting < 90000);
    recovery = {
      durationMs: Math.round(performance.now() - waiting),
      httpStatus: response.status,
    };
    check(
      "Quota recovers without configuration change",
      response.status === 200 &&
        responseSchemas.health.safeParse(await response.json()).success,
    );
  } catch (error) {
    failures.push(error instanceof Error ? error.name : "UnknownError");
  }
  return {
    status:
      !failures.length &&
      checks.length &&
      checks.every((c) => c.status === "PASS")
        ? "PASS"
        : "FAIL",
    checkedAt: new Date().toISOString(),
    origin: base.origin,
    durationMs: Math.round(performance.now() - started),
    scope:
      "At most 260 HEAD requests with eight concurrent requests and at most eight starts per second, plus stateless rejection and read-only recovery probes. No emails, payment operations or valid business mutations. This verifies ingress enforcement, not representative user capacity.",
    probeTarget: staticFixture
      ? "Temporary static asset under /api"
      : "Unknown path under /api",
    burst,
    recovery,
    checks,
    failures,
  };
}
