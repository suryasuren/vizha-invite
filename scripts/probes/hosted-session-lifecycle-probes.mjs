import assert from "node:assert/strict";
import { chromium } from "playwright";
import { hostedOrigin } from "./hosted-edge-probes.mjs";

export async function hostedSessionLifecycleProbes(
  fixture,
  expectedOrigin,
  sessionStore,
  scenario,
  { deploymentIds = [], afterRevocation } = {},
) {
  const origin = hostedOrigin(expectedOrigin).origin;
  assert.equal(fixture.origin, origin);
  assert.equal(fixture.accounts.length, 1);
  assert.match(
    fixture.accounts[0].email,
    /^acceptance-[a-f0-9-]{36}-a@example\.invalid$/,
  );
  assert(["renewal-revocation", "expiry"].includes(scenario));
  assert(deploymentIds.every((id) => /^[a-f0-9]{32,200}$/.test(id)));
  assert(!afterRevocation || new Set(deploymentIds).size === 2);
  const report = {
    origin,
    scenario,
    checkedAt: new Date().toISOString(),
    status: "RUNNING",
    checks: [],
    scope:
      "Only the exact generated fixture session is aged or expired; no system clock changes, real emails or payments. Cookies remain in memory.",
  };
  const check = (name, passed) => {
    report.checks.push({ name, status: passed ? "PASS" : "FAIL" });
    assert.ok(passed, name);
  };
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    context.setDefaultTimeout(20000);
    const page = await context.newPage();
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    const call = (path, body) =>
      page.evaluate(
        async ({ path, body }) => {
          const response = await fetch(path, {
            method: body === undefined ? "GET" : "POST",
            credentials: "same-origin",
            signal: AbortSignal.timeout(15000),
            cache: "no-store",
            headers: {
              Accept: "application/json",
              ...(body === undefined
                ? {}
                : { "Content-Type": "application/json" }),
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          });
          return {
            status: response.status,
            body: await response.json(),
            cache: response.headers.get("cache-control"),
          };
        },
        { path, body },
      );
    const signed = await call(
      "/api/auth/sign-in/email-otp/",
      fixture.accounts[0],
    );
    check(
      "Generated fixture signs in",
      signed.status === 200 && signed.body.ok,
    );
    const original = (await context.cookies()).find((value) =>
      value.name.includes("session_token"),
    );
    check(
      "Initial HTTPS cookie is secure and inaccessible to JavaScript",
      original?.secure && original.httpOnly,
    );
    if (scenario === "expiry") {
      await sessionStore("expire");
      const expired = await call("/api/session/");
      check(
        "Expired server session returns a private guest response",
        expired.status === 200 &&
          expired.body.user === null &&
          /no-store/.test(expired.cache),
      );
      check(
        "Browser removes the expired session cookie",
        !(await context.cookies()).some(
          (value) => value.name === original.name,
        ),
      );
      check(
        "Expired session is removed from the database",
        (await sessionStore("inspect")).sessionCount === 0,
      );
    } else {
      const profile = await call("/api/profile/", {
        name: "Acceptance Fixture",
        mobile: "9876543210",
        whatsappMobile: "9876543210",
        state: "Tamil Nadu",
      });
      check("Generated fixture profile saved", profile.status === 200);
      const aged = await sessionStore("age");
      await context.addCookies([
        { ...original, expires: aged.expiresAt / 1000 },
      ]);
      const protectedRead = await call("/api/cart/");
      check(
        "Aged session still authorizes a protected read",
        protectedRead.status === 200,
      );
      check(
        "Protected read does not silently extend database expiry",
        (await sessionStore("inspect")).expiresAt === aged.expiresAt,
      );
      const configuration = await call("/api/payments/config/");
      check(
        "Payment configuration preserves the test checkout contract",
        configuration.status === 200 && configuration.body.mode === "test",
      );
      check(
        "Payment configuration does not silently extend database expiry",
        (await sessionStore("inspect")).expiresAt === aged.expiresAt,
      );
      const afterConfiguration = (await context.cookies()).find(
        (value) => value.name === original.name,
      );
      check(
        "Payment configuration does not change browser expiry",
        Math.abs(afterConfiguration.expires * 1000 - aged.expiresAt) < 2000,
      );
      const renewed = await call("/api/session/");
      check(
        "Session renewal preserves private response contract without a token",
        renewed.status === 200 &&
          renewed.body.user?.email === fixture.accounts[0].email &&
          !Object.hasOwn(renewed.body, "token") &&
          /no-store/.test(renewed.cache),
      );
      const cookie = (await context.cookies()).find(
        (value) => value.name === original.name,
      );
      check(
        "Browser expiry advances by the simulated two-day age",
        cookie?.expires > aged.expiresAt / 1000 + 86400,
      );
      check(
        "Renewed cookie retains HTTPS security and configured origin/path",
        cookie?.secure &&
          cookie.httpOnly &&
          cookie.sameSite === "Lax" &&
          cookie.domain === new URL(origin).hostname &&
          cookie.path === "/",
      );
      const stored = await sessionStore("inspect");
      check(
        "Browser and database expiry agree within two seconds",
        Math.abs(cookie.expires * 1000 - stored.expiresAt) < 2000,
      );
      check(
        "Renewed lifetime is seven days",
        Math.abs(cookie.expires - Date.now() / 1000 - 604800) < 60,
      );
      await sessionStore("age");
      const concurrent = await page.evaluate(async () => {
        const call = async (path, method) => {
          const response = await fetch(path, {
            method,
            cache: "no-store",
            signal: AbortSignal.timeout(15000),
            headers: { "Content-Type": "application/json" },
            ...(method === "POST" ? { body: "{}" } : {}),
          });
          const body = await response.json();
          return {
            status: response.status,
            userPresent: !!body.user,
            requestId: response.headers.get("x-request-id"),
          };
        };
        const reads = Array.from({ length: 6 }, () =>
          call("/api/session/", "GET"),
        );
        const logout = await call("/api/auth/sign-out/", "POST");
        return { logout, reads: await Promise.all(reads) };
      });
      check(
        "Logout succeeds while six renewal reads overlap",
        concurrent.logout.status === 200,
      );
      check(
        "Overlapping reads keep the session contract without infrastructure failures",
        concurrent.reads.every((row) => row.status === 200),
      );
      check(
        "Concurrent requests have distinct application correlation IDs",
        concurrent.reads.every((row) =>
          /^[a-f0-9-]{36}$/.test(row.requestId),
        ) && new Set(concurrent.reads.map((row) => row.requestId)).size === 6,
      );
      report.concurrentReads = concurrent.reads.length;
      for (let i = 0; i < 3; i++)
        check(
          `Post-logout read ${i + 1} remains guest`,
          (await call("/api/session/")).body.user === null,
        );
      check(
        "Renewal cannot recreate the revoked database session",
        (await sessionStore("inspect")).sessionCount === 0,
      );
      check(
        "Browser has no session cookie after the race settles",
        !(await context.cookies()).some(
          (value) => value.name === original.name,
        ),
      );
      if (afterRevocation) {
        await afterRevocation(async (phase) => {
          for (const [index, deploymentId] of deploymentIds.entries()) {
            for (const path of ["/api/session/", "/api/cart/"]) {
              const response = await context.request.get(origin + path, {
                timeout: 15000,
                headers: {
                  Cookie: original.name + "=" + original.value,
                  "x-deployment-id": deploymentId,
                },
              });
              const body = await response.json();
              check(
                `${phase} version ${index + 1} rejects revoked cookie at ${path}`,
                path === "/api/session/"
                  ? response.status() === 200 && body.user === null
                  : response.status() === 401 &&
                      body.code === "UNAUTHENTICATED",
              );
              check(
                `${phase} version ${index + 1} keeps ${path} private`,
                /no-store/.test(response.headers()["cache-control"] || ""),
              );
            }
          }
        });
        report.replayedDeploymentIds = deploymentIds;
      }
    }
    const replay = await context.request.get(origin + "/api/cart/", {
      timeout: 15000,
      headers: { Cookie: original.name + "=" + original.value },
    });
    check(
      "Old cookie replay cannot access protected cart data",
      replay.status() === 401,
    );
    report.status = "PASS";
  } catch (error) {
    report.status = "FAIL";
    report.failure = error.name;
  } finally {
    await browser.close();
  }
  return report;
}
