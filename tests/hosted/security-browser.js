// Run in the owner's authenticated Netlify preview tab, with no application user.
// Responses are checked in memory; bodies, cookies and signed URLs are not retained.
export function runHostedSecurityChecks() {
  const origin = "https://six-batches--vizha-readiness-1a7b6313.netlify.app";
  if (location.origin !== origin) throw Error("Isolated preview required");
  if (window.__hostedSecurityChecks) throw Error("Checks already started");
  const report = {
    status: "RUNNING",
    startedAt: new Date().toISOString(),
    scope:
      "Bounded guest HTTP boundary checks on the protected staging preview",
    checks: [],
  };
  window.__hostedSecurityChecks = report;
  const call = (path, options = {}) =>
    fetch(path, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      ...options,
    });
  const guest = async () => {
    const response = await call("/api/session/");
    if (response.status !== 200 || (await response.json()).user)
      throw Error("A healthy guest session is required");
  };
  const probe = async (path, method, expected, privateResponse = false) => {
    try {
      const response = await call(path, {
        method,
        ...(method !== "GET"
          ? { headers: { "Content-Type": "application/json" }, body: "{}" }
          : {}),
      });
      const body = await response.text();
      const checks = {
        expectedStatus: response.status === expected,
        noCredentialOrStackDisclosure:
          !/postgres(?:ql)?:\/\/|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|STAGING_DATABASE_URL=|at [^\n]+\.(?:js|ts):\d+:\d+|\[remote "origin"\]/.test(
            body,
          ),
        ...(privateResponse
          ? {
              noStore: /\bno-store\b/.test(
                response.headers.get("cache-control") || "",
              ),
              noWildcardCORS:
                response.headers.get("access-control-allow-origin") !== "*",
            }
          : {}),
      };
      report.checks.push({
        path,
        method,
        httpStatus: response.status,
        expected,
        status: Object.values(checks).every(Boolean) ? "PASS" : "FAIL",
        checks,
      });
    } catch (error) {
      report.checks.push({ path, method, status: "FAIL", error: error.name });
    }
  };
  void (async () => {
    await guest();
    // Empty guest requests cannot reach business mutations: authentication must
    // reject before payload validation, storage access or provider operations.
    const id = crypto.randomUUID();
    for (const [path, methods] of [
      ["/api/cart/", ["GET", "PUT"]],
      [`/api/cart/items/${id}/`, ["PUT", "DELETE"]],
      ["/api/orders/", ["GET"]],
      ["/api/profile/", ["POST"]],
      ["/api/photo-uploads/", ["GET", "POST"]],
      [`/api/photo-uploads/${id}/`, ["GET", "PATCH", "DELETE"]],
      [`/api/photo-uploads/${id}/chunks/0/`, ["GET", "PUT"]],
      [`/api/photo-uploads/${id}/complete/`, ["POST"]],
      ["/api/payments/orders/", ["POST"]],
      ["/api/payments/status/", ["POST"]],
      ["/api/payments/verify/", ["POST"]],
    ]) {
      for (const method of methods) await probe(path, method, 401, true);
    }
    for (const path of [
      "/.env.local",
      "/.git/config/",
      "/.local/staging/local-test-environment.json",
      "/src/server/environment.ts",
      "/package.json",
      "/api/dev/review-email/",
    ])
      await probe(path, "GET", 404);
    for (const path of ["/api/catalogue/", "/api/storefront/catalogue/"])
      for (const query of ["page=0", "page=1&page=2", "page=1%27%20OR%201%3D1"])
        await probe(`${path}?${query}`, "GET", 400, true);
    for (const path of ["/api/catalogue/", "/api/orders/", "/api/session/"])
      await probe(path, "POST", 405);
    for (const path of ["/_next/image/", "/.netlify/images/"])
      for (const source of [
        "/api/session/",
        "/assets/../api/session/",
        "https://example.invalid/image.webp",
      ])
        await probe(
          `${path}?${new URLSearchParams({ url: source, w: "640", q: "75" })}`,
          "GET",
          400,
          true,
        );
    await guest();
    const health = await call("/api/health/");
    if (health.status !== 200 || (await health.json()).status !== "ready")
      throw Error("Post-check readiness failed");
    report.status = report.checks.every((check) => check.status === "PASS")
      ? "PASS"
      : "FAIL";
    report.completedAt = new Date().toISOString();
  })().catch((error) => {
    report.status = "FAIL";
    report.error = error.message;
  });
  return "Started bounded staging security checks";
}
