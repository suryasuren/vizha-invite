import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const origin = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const results = [];
await mkdir("performance-results", { recursive: true });
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  let release;
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = [];
    const footerPrefetches = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (
        url.searchParams.has("_rsc") &&
        ["/shipping/", "/refunds/", "/terms/", "/privacy/"].includes(
          url.pathname,
        )
      )
        footerPrefetches.push(url.pathname);
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() =>
      sessionStorage.setItem("vizha-nav-location-asked", "1"),
    );
    let held = false;
    const gate = new Promise((resolve) => (release = resolve));
    await page.route("**/_next/static/chunks/*.js", async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      if (!held && body.includes("fs-slide-end")) {
        held = true;
        await gate;
      }
      await route.fulfill({ response, body });
    });
    const start = Date.now();
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    const retry = page.getByRole("button", { name: "Try again", exact: true });
    await retry.waitFor({ timeout: 22000 });
    assert(held, "The actual storefront module must be held by the test");
    const elapsedMs = Date.now() - start;
    assert(elapsedMs >= 14000 && elapsedMs < 22000);
    assert.equal(await page.locator('[data-ready="true"]').count(), 0);
    release();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('[data-ready="true"]').count(), 0);
    assert.equal(await retry.count(), 1);
    await retry.click();
    await page.locator('[data-ready="true"]').waitFor({ timeout: 15000 });
    assert.equal(await retry.count(), 0);
    assert.deepEqual(
      footerPrefetches,
      [],
      "Footer visibility must not start speculative requests during recovery",
    );
    assert.deepEqual(errors, []);
    results.push({
      browser: name,
      status: "PASS",
      elapsedMs,
      assertions: [
        "Actual module download stall reaches the startup deadline",
        "The existing retry action becomes available",
        "A late module cannot activate the failed page",
        "Retry reloads and initializes successfully without page errors",
        "Footer visibility does not trigger speculative policy-page requests",
      ],
    });
  } catch (error) {
    results.push({ browser: name, status: "FAIL", error: error.message });
  } finally {
    release?.();
    await browser.close();
  }
  await writeFile(
    "performance-results/page-initialization.json",
    JSON.stringify(results, null, 2),
  );
  console.log(name, results.at(-1).status);
}
if (results.length !== 3 || results.some((result) => result.status !== "PASS"))
  process.exitCode = 1;
