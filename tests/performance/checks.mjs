export const lighthouseRoutes = [
  "/",
  "/e-invitations/",
  "/studio/?design=1&language=ta",
];
export const lighthouseProfiles = ["mobile", "desktop"];

export function allPassed(results) {
  return (
    Array.isArray(results) &&
    results.length > 0 &&
    results.every((row) => row.status === "PASS")
  );
}

export function evaluateLighthouse(reports) {
  const results = [];
  const check = (route, profile, metric, actual, target, passes) =>
    results.push({
      route,
      profile,
      metric,
      actual: actual ?? null,
      target,
      status: passes ? "PASS" : "FAIL",
    });
  if (!Array.isArray(reports)) reports = [];
  check("all", "all", "report-count", reports.length, 6, reports.length === 6);
  for (const route of lighthouseRoutes)
    for (const profile of lighthouseProfiles) {
      const matching = reports.filter(
        (r) => r?.route === route && r.formFactor === profile,
      );
      check(
        route,
        profile,
        "profile-coverage",
        matching.length,
        1,
        matching.length === 1,
      );
      if (matching.length !== 1) continue;
      const report = matching[0];
      if (report.environment === "staging")
        check(
          route,
          profile,
          "staging-indexing-policy",
          report.indexingPolicyValid,
          true,
          report.indexingPolicyValid === true,
        );
      check(
        route,
        profile,
        "runtime",
        report.runtimeError ?? null,
        "no runtime error",
        !report.runtimeError,
      );
      check(
        route,
        profile,
        "content",
        report.contentValid,
        true,
        report.contentValid === true,
      );
      for (const [metric, target] of Object.entries({
        "largest-contentful-paint": 2500,
        "cumulative-layout-shift": 0.1,
        "total-blocking-time": 200,
        "first-contentful-paint": 1800,
        "server-response-time": 800,
      })) {
        const actual = report.metrics?.[metric];
        check(
          route,
          profile,
          metric,
          actual,
          target,
          Number.isFinite(actual) && actual >= 0 && actual <= target,
        );
      }
      for (const [category, target] of Object.entries({
        performance: 0.95,
        accessibility: 0.95,
        "best-practices": 0.95,
        seo: 0.95,
      })) {
        if (category === "seo" && route.startsWith("/studio/")) continue;
        const actual = report.scores?.[category];
        check(
          route,
          profile,
          category,
          actual,
          target,
          Number.isFinite(actual) && actual >= target && actual <= 1,
        );
      }
    }
  return results;
}
