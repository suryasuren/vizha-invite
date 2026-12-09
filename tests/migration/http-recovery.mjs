import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";
import { authenticateTestContext } from "../helpers/test-auth.ts";

const origin = process.env.AUDIT_URL;
assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
assert.equal(new URL(origin).hostname, "127.0.0.1");
const results = [];
await mkdir("performance-results", { recursive: true });
const report = "performance-results/http-recovery.json";
await writeFile(report, JSON.stringify({ status: "INCOMPLETE", results }));
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    const context = await browser.newContext();
    await authenticateTestContext(context, origin);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let requests = [],
      cancelling = false,
      dated = false;
    await page.route(/\/api\/orders\/(?:\?|$)/, async (route) => {
      requests.push(performance.now());
      if (cancelling || requests.length === 1)
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          headers: dated
            ? {
                Date: "Thu, 01 Jan 2026 00:00:00 GMT",
                "Retry-After": dated,
              }
            : { "Retry-After": cancelling ? "2" : "1" },
          body: JSON.stringify({ error: "Please wait.", code: "RATE_LIMITED" }),
        });
      else await route.continue();
    });
    await page.goto(`${origin}/account/#orders`);
    await page.locator("[data-ready=true]").waitFor();
    await page
      .locator("#account-orders")
      .getByRole("heading", { name: "Your first celebration awaits." })
      .waitFor({ state: "attached" });
    assert.equal(requests.length, 2);
    const retryMs = requests[1] - requests[0];
    assert(retryMs >= 1000, "Retry occurred before Retry-After");
    assert(retryMs < 15000, "Retry exceeded the shared deadline");
    results.push({
      browser: name,
      scenario: "GET recovers after the server minimum",
      retryMs: Math.round(retryMs),
      status: "PASS",
    });

    for (const date of [
      "Thu, 01 Jan 2026 00:00:01 GMT",
      "Thursday, 01-Jan-26 00:00:01 GMT",
      "Thu Jan  1 00:00:01 2026",
    ]) {
      dated = date;
      requests = [];
      await page.reload();
      await page.locator("[data-ready=true]").waitFor();
      await page
        .locator("#account-orders")
        .getByRole("heading", { name: "Your first celebration awaits." })
        .waitFor({ state: "attached" });
      assert.equal(requests.length, 2);
      const datedRetryMs = requests[1] - requests[0];
      assert(datedRetryMs >= 1000, "Device clock shortened the server minimum");
      assert(datedRetryMs < 15000, "Dated retry exceeded the shared deadline");
      results.push({
        browser: name,
        scenario: "dated server minimum survives a different device clock",
        date,
        retryMs: Math.round(datedRetryMs),
        status: "PASS",
      });
    }
    dated = false;

    let writes = 0;
    await page.route("**/api/auth/sign-out/", async (route) => {
      writes++;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Recovery probe: sign-out unavailable",
          code: "UNAVAILABLE",
        }),
      });
    });
    await page.locator("[data-account-logout]").click();
    await page
      .locator(".app-notification-message")
      .filter({ hasText: "Recovery probe: sign-out unavailable" })
      .waitFor();
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(writes, 1, "An uncertain mutation was replayed");
    assert(
      (await (await context.request.get(`${origin}/api/session/`)).json()).user,
    );
    results.push({
      browser: name,
      scenario: "failed logout is not automatically replayed",
      status: "PASS",
    });

    cancelling = true;
    requests = [];
    const limited = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/orders/" &&
        response.status() === 429,
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await limited;
    await page.locator("[data-ready=true]").waitFor();
    assert.equal(
      requests.length,
      1,
      "Navigation probe must begin while the first retry is still pending",
    );
    await page.evaluate(() =>
      document.querySelector('a[href="/help/"]').click(),
    );
    await page.waitForURL(`${origin}/help/`);
    await page.locator("[data-ready=true]").waitFor();
    await new Promise((resolve) => setTimeout(resolve, 2400));
    assert.equal(
      requests.length,
      1,
      "A disposed account page retried its private read",
    );
    assert.deepEqual(errors, []);
    results.push({
      browser: name,
      scenario: "route disposal cancels pending read backoff",
      status: "PASS",
    });
    await context.close();
  } catch (error) {
    results.push({ browser: name, status: "FAIL", error: error.message });
  } finally {
    await browser.close();
    await writeFile(
      report,
      JSON.stringify(
        {
          status:
            results.length < 18
              ? "INCOMPLETE"
              : results.every((row) => row.status === "PASS")
                ? "PASS"
                : "FAIL",
          results,
        },
        null,
        2,
      ),
    );
  }
}
const passed =
  results.length === 18 && results.every((row) => row.status === "PASS");
await writeFile(
  report,
  JSON.stringify({ status: passed ? "PASS" : "FAIL", results }, null, 2),
);
console.log(results);
if (!passed) process.exitCode = 1;
