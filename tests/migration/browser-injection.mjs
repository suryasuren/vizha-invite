import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";

const origin = process.env.AUDIT_URL;
assert(origin && new URL(origin).origin === origin);
assert(
  (new URL(origin).hostname === "127.0.0.1" &&
    new URL(origin).protocol === "http:") ||
    origin === "https://vizha-readiness-1a7b6313.netlify.app",
  "Only isolated local or approved hosted staging is supported",
);
const payloads = [
  '<img data-injection-probe="yes" src=x onerror="window.injectionExecuted=true">',
  '</script><script data-injection-probe="yes">window.injectionExecuted=true</script>',
  '"><svg data-injection-probe="yes" onload="window.injectionExecuted=true">',
];
const results = [];
const directory = origin.startsWith("https:")
  ? "performance-results/hosted"
  : "performance-results";
await mkdir(directory, { recursive: true });
const output = `${directory}/browser-injection.json`;
await writeFile(output, JSON.stringify({ status: "INCOMPLETE", origin }));
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  const checks = [];
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const prefetches = new Set();
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.origin === origin && url.searchParams.has("_rsc"))
        prefetches.add(request);
    });
    const finished = (request) => prefetches.delete(request);
    page.on("requestfinished", finished);
    page.on("requestfailed", finished);
    const settlePrefetches = async () => {
      // These are independent injection fixtures, not navigation-cancellation
      // tests. Finish any real Next prefetch before replacing its document.
      await page.mouse.move(-1, -1);
      const deadline = Date.now() + 20000;
      while (prefetches.size) {
        assert(Date.now() < deadline, "Next prefetch did not settle");
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    };
    const navigate = async (url) => {
      await settlePrefetches();
      await page.goto(url);
    };
    const errors = [],
      dialogs = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("dialog", async (dialog) => {
      dialogs.push(dialog.type());
      await dialog.dismiss();
    });
    await page.addInitScript(() =>
      sessionStorage.setItem("vizha-nav-location-asked", "1"),
    );
    const safe = async () => {
      assert.equal(
        await page.locator("[data-injection-probe]").count(),
        0,
        "Payload must remain text, even when CSP prevents execution",
      );
      assert.equal(
        await page.evaluate(() => Boolean(window.injectionExecuted)),
        false,
      );
      assert.equal(new URL(page.url()).origin, origin);
      assert.deepEqual(dialogs, []);
    };
    await navigate(origin + "/e-invitations/");
    await page.locator("[data-ready=true]").waitFor();
    await page.keyboard.press("Control+k");
    for (const payload of payloads) {
      await page.locator("#invitation-search").fill(payload);
      await page.waitForFunction(
        (value) =>
          document
            .querySelector(".sx-results-head h3")
            ?.textContent.includes(value),
        payload,
      );
      await safe();
      checks.push("Search renders hostile text without creating elements");
    }
    for (const payload of payloads) {
      await settlePrefetches();
      const [session] = await Promise.all([
        page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/api/session/" &&
            response.request().method() === "GET",
        ),
        page.goto(
          origin +
            "/login/?next=" +
            encodeURIComponent("javascript:" + payload) +
            "&error=" +
            encodeURIComponent(payload),
        ),
      ]);
      await page.locator("[data-ready=true]").waitFor();
      assert.equal(session.status(), 200);
      await safe();
      checks.push(
        "Hostile return URL and query text do not execute or leave the origin",
      );
    }
    await page.evaluate((values) => {
      localStorage.setItem(
        "vizha-studio-uploads-v1",
        JSON.stringify(
          values.map((name) => ({
            src: 'data:image/png;base64,AA==" onerror="window.injectionExecuted=true',
            name,
            w: 100,
            h: 100,
          })),
        ),
      );
    }, payloads);
    await navigate(origin + "/studio/?design=1&language=ta");
    await page.locator("[data-ready=true]").waitFor();
    assert.equal(await page.locator("#upload-gallery .upload-tile").count(), 0);
    await safe();
    checks.push("Persisted malformed photo metadata is discarded");
    assert.deepEqual(errors, []);
    results.push({ browser: name, status: "PASS", checks });
  } catch (error) {
    results.push({
      browser: name,
      status: "FAIL",
      checks,
      error: error.message,
    });
  } finally {
    await browser.close();
    await writeFile(
      output,
      JSON.stringify(
        {
          status: results.some((result) => result.status === "FAIL")
            ? "FAIL"
            : results.length === 3
              ? "PASS"
              : "INCOMPLETE",
          origin,
          checkedAt: new Date().toISOString(),
          scope:
            "Real public page search, return URLs and persisted browser photo metadata in three engines. No real customer data, authentication, emails or payments. Stored account data and provider payloads have separate acceptance.",
          results,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(results.at(-1));
  }
}
if (results.some((result) => result.status !== "PASS")) process.exitCode = 1;
