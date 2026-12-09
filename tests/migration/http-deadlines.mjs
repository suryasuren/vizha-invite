import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";
import { authenticateTestContext } from "../helpers/test-auth.ts";
import { stalledOrigin } from "../helpers/stalled-origin.mjs";

const upstream = process.env.AUDIT_URL;
assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
assert.equal(new URL(upstream).hostname, "127.0.0.1");
const results = [];
const report = "performance-results/http-deadlines.json";
await mkdir("performance-results", { recursive: true });
await writeFile(report, JSON.stringify({ status: "INCOMPLETE", results }));

for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  const proxy = await stalledOrigin(upstream);
  let page;
  try {
    const context = await browser.newContext();
    await authenticateTestContext(context, upstream);
    page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const mode of ["headers", "body"]) {
      proxy.setMode(mode);
      const before = proxy.requests.length;
      if (mode === "headers")
        await page.goto(`${proxy.origin}/account/#orders`);
      else await page.reload();
      await page.locator("[data-ready=true]").waitFor();
      await page
        .locator("#account-orders")
        .filter({
          hasText: "Your purchase history is temporarily unavailable.",
        })
        .waitFor();
      const entry = proxy.requests.at(-1);
      const elapsedMs = performance.now() - entry.started;
      assert(elapsedMs >= 14500 && elapsedMs < 20000);
      assert.equal(
        proxy.requests.length,
        before + 1,
        "A timed-out read was replayed",
      );
      for (let attempt = 0; attempt < 20 && !entry.closed; attempt++)
        await page.waitForTimeout(50);
      assert(entry.closed, "The stalled network connection was not cancelled");
      assert(await page.locator("#account-orders-more").isEnabled());
      proxy.setMode("pass");
      await page.locator("#account-orders-more").click();
      await page
        .locator("#account-orders")
        .getByRole("heading", { name: "Your first celebration awaits." })
        .waitFor();
      results.push({
        browser: name,
        scenario: `stalled ${mode} reaches its deadline and explicit retry recovers`,
        elapsedMs: Math.round(elapsedMs),
        status: "PASS",
      });
    }
    proxy.setMode("headers");
    const pending = page.waitForRequest(
      (request) => new URL(request.url()).pathname === "/api/orders/",
    );
    await page.reload();
    await pending;
    await page.locator("[data-ready=true]").waitFor();
    const cancelled = page.waitForEvent("requestfailed", {
      predicate: (request) =>
        new URL(request.url()).pathname === "/api/orders/",
      timeout: 5000,
    });
    await page.evaluate(() =>
      document.querySelector('a[href="/help/"]').click(),
    );
    await cancelled;
    await page.waitForURL(`${proxy.origin}/help/`);
    await page.locator("[data-ready=true]").waitFor();
    await page.waitForTimeout(500);
    assert(proxy.requests.at(-1).closed);
    assert.equal(await page.locator(".app-notification-message").count(), 0);
    assert.deepEqual(errors, []);
    results.push({
      browser: name,
      scenario:
        "navigation cancels an in-flight read without a late notification",
      status: "PASS",
    });
    await context.close();
  } catch (error) {
    results.push({
      browser: name,
      status: "FAIL",
      error: error.message,
      diagnostics: page
        ? await page
            .evaluate(() => ({
              path: location.pathname + location.hash,
              orders: document.querySelector("#account-orders")?.textContent,
              selectedPanel: document
                .querySelector("[data-panel]:not([hidden])")
                ?.getAttribute("data-panel"),
            }))
            .catch(() => null)
        : null,
    });
  } finally {
    await browser.close();
    await proxy.close();
    await writeFile(
      report,
      JSON.stringify({ status: "INCOMPLETE", results }, null, 2),
    );
  }
}
const passed =
  results.length === 9 && results.every((row) => row.status === "PASS");
await writeFile(
  report,
  JSON.stringify({ status: passed ? "PASS" : "FAIL", results }, null, 2),
);
console.log(results);
if (!passed) process.exitCode = 1;
