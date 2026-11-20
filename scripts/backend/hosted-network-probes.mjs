import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";

/** Browser faults are injected into the real deployed bundle; provider outages are not simulated on the server. */
export async function hostedNetworkProbes(fixture, engineName) {
  const origin = "https://vizha-readiness-1a7b6313.netlify.app";
  assert.equal(fixture.origin, origin);
  assert.equal(fixture.accounts.length, 1);
  assert.match(
    fixture.accounts[0].email,
    /^acceptance-[a-f0-9-]{36}-a@example\.invalid$/,
  );
  const engine = { chromium, firefox, webkit }[engineName];
  assert(engine);
  const report = {
    status: "INCOMPLETE",
    browser: engineName,
    origin,
    checkedAt: new Date().toISOString(),
    checks: [],
    scope:
      "Real deployed browser bundle and authenticated staging API. Read-response faults and failed logout are injected only in this isolated browser. No email, provider payment or real server outage. Local TCP-stall tests separately verify socket cancellation.",
  };
  const browser = await engine.launch();
  let phase = "sign-in",
    page;
  try {
    const context = await browser.newContext();
    const call = (path, data) =>
      context.request.post(origin + path, {
        headers: { Origin: origin },
        data,
      });
    assert.equal(
      (
        await call("/api/auth/sign-in/email-otp/", fixture.accounts[0])
      ).status(),
      200,
    );
    assert.equal(
      (
        await call("/api/profile/", {
          name: "Network Acceptance",
          mobile: "9876543210",
          whatsappMobile: "9876543210",
          state: "Tamil Nadu",
        })
      ).status(),
      200,
    );
    page = await context.newPage();
    page.setDefaultTimeout(22000);
    const errors = [];
    page.on("pageerror", () => errors.push("browser runtime error"));
    let mode = "pass",
      requests = [];
    await page.route(/\/api\/orders\/(?:\?|$)/, async (route) => {
      requests.push(performance.now());
      if (mode === "network") return route.abort("failed");
      if (mode === "stall") return;
      if ((mode === "rate" && requests.length === 1) || mode === "backoff")
        return route.fulfill({
          status: 429,
          contentType: "application/json",
          headers: { "Retry-After": mode === "rate" ? "1" : "2" },
          body: JSON.stringify({ error: "Please wait.", code: "RATE_LIMITED" }),
        });
      if (mode === "schema")
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ orders: "invalid" }),
        });
      if (mode === "version")
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "X-API-Version": "2" },
          body: JSON.stringify({ orders: [] }),
        });
      if (mode === "html")
        return route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<script>window.invalidReplyExecuted=true</script>",
        });
      return route.continue();
    });
    const ready = () => page.locator("[data-ready=true]").waitFor();
    const empty = () => page.locator("#account-orders .empty-panel").waitFor();
    const unavailable = () =>
      page
        .locator("#account-orders")
        .filter({
          hasText: "Your purchase history is temporarily unavailable.",
        })
        .waitFor();
    const record = (scenario, measurements = {}) =>
      report.checks.push({ scenario, status: "PASS", ...measurements });
    mode = "rate";
    phase = "initial account read";
    await page.goto(origin + "/account/#orders", {
      waitUntil: "domcontentloaded",
    });
    await ready();
    await empty();
    assert.equal(requests.length, 2);
    const delay = requests[1] - requests[0];
    assert(delay >= 1000 && delay < 15000);
    record("429 honors Retry-After and recovers through the real API", {
      retryMs: Math.round(delay),
    });
    for (const scenario of ["schema", "version", "html", "network", "stall"]) {
      phase = scenario;
      mode = scenario;
      requests = [];
      await page.reload({ waitUntil: "domcontentloaded" });
      await ready();
      await unavailable();
      const elapsed = performance.now() - requests[0];
      assert.equal(requests.length, scenario === "network" ? 2 : 1);
      if (scenario === "stall") assert(elapsed >= 14500 && elapsed < 21000);
      assert.equal(
        await page.evaluate(() => Boolean(window.invalidReplyExecuted)),
        false,
      );
      assert(await page.locator("#account-orders-more").isEnabled());
      mode = "pass";
      await page.locator("#account-orders-more").click();
      await empty();
      record(`${scenario} failure is bounded and an explicit retry recovers`, {
        elapsedMs: Math.round(elapsed),
      });
    }
    let writes = 0;
    await page.route("**/api/auth/sign-out/", async (route) => {
      writes++;
      return route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Acceptance logout unavailable",
          code: "UNAVAILABLE",
        }),
      });
    });
    await page.locator("[data-account-logout]").click();
    await page
      .locator(".app-notification-message")
      .filter({ hasText: "Acceptance logout unavailable" })
      .waitFor();
    await page.waitForTimeout(500);
    assert.equal(writes, 1);
    assert(
      (await (await context.request.get(origin + "/api/session/")).json()).user,
    );
    record("An uncertain mutation is not automatically replayed");
    mode = "backoff";
    requests = [];
    const limited = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/orders/" &&
        response.status() === 429,
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await limited;
    await ready();
    await page.evaluate(() =>
      document.querySelector('a[href="/help/"]').click(),
    );
    await page.waitForURL(origin + "/help/");
    await ready();
    await page.waitForTimeout(2400);
    assert.equal(requests.length, 1);
    assert.deepEqual(errors, []);
    record("Navigation cancels retry backoff without late browser errors");
    assert.equal((await call("/api/auth/sign-out/", {})).status(), 200);
    report.status = "PASS";
    await context.close();
  } catch (error) {
    report.status = "FAIL";
    report.failure = {
      name: error.name,
      phase,
      path: page ? new URL(page.url()).pathname : null,
      message:
        "Hosted network acceptance stopped; no account identifiers or cookies reported.",
    };
  } finally {
    await browser.close();
  }
  return report;
}
