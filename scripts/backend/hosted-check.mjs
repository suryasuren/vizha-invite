import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { responseSchemas } from "../../src/server/api/contracts.js";

const url = new URL(process.argv[2]);
assert.equal(url.protocol, "https:");
assert.equal(
  url.origin + "/",
  url.href,
  "Supply only the deployed HTTPS origin.",
);
assert(!url.username && !url.password);
const checks = [];
await mkdir("performance-results/hosted", { recursive: true });
const report = "performance-results/hosted/read-only.json";
await writeFile(
  report,
  JSON.stringify({ status: "INCOMPLETE", origin: url.origin }),
);
for (const [path, schema] of [
  ["/api/health/", "health"],
  ["/api/session/", "session"],
  ["/api/payments/config/", "paymentConfig"],
]) {
  const entry = { path, status: "FAIL", failures: [] };
  try {
    const response = await fetch(new URL(path, url), {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: { Accept: "application/json" },
    });
    entry.httpStatus = response.status;
    entry.tlsCertificate = "verified by default Node TLS trust";
    const body = await response.json();
    if (response.status !== 200) entry.failures.push("Expected HTTP 200");
    if (!responseSchemas[schema].safeParse(body).success)
      entry.failures.push("Current response contract mismatch");
    if (!/^[a-f0-9-]{36}$/i.test(response.headers.get("x-request-id") || ""))
      entry.failures.push("Current release correlation header missing");
    if (!/no-store/.test(response.headers.get("cache-control") || ""))
      entry.failures.push("Private no-store cache policy missing");
    if (response.headers.get("x-content-type-options") !== "nosniff")
      entry.failures.push("nosniff missing");
    if (
      !/max-age=[1-9]\d*/i.test(
        response.headers.get("strict-transport-security") || "",
      )
    )
      entry.failures.push("HSTS missing");
    if (schema === "session" && body.user !== null)
      entry.failures.push("Anonymous session unexpectedly authenticated");
    entry.status = entry.failures.length ? "FAIL" : "PASS";
  } catch (error) {
    entry.failures.push(error.name);
  }
  checks.push(entry);
}
const result = {
  status: checks.every((row) => row.status === "PASS") ? "PASS" : "FAIL",
  origin: url.origin,
  checkedAt: new Date().toISOString(),
  scope:
    "unauthenticated read-only probes; deployment environment and release identity are not established; no provider actions",
  checks,
};
await writeFile(report, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
if (result.status !== "PASS") process.exitCode = 1;
