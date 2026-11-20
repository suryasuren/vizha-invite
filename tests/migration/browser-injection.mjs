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
  // Each independent hostile-input fixture starts with its own document and
  // storage. Navigation cancellation is covered by the navigation suites.
  const fixture = async (run) => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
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
        assert.deepEqual(errors, []);
      };
      await run(page, safe);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  };
  try {
    await fixture(async (page, safe) => {
      await page.goto(origin + "/e-invitations/");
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
    });
    for (const payload of payloads) {
      await fixture(async (page, safe) => {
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
      });
    }
    await fixture(async (page, safe) => {
      await page.addInitScript((values) => {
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
      await page.goto(origin + "/studio/?design=1&language=ta");
      await page.locator("[data-ready=true]").waitFor();
      assert.equal(
        await page.locator("#upload-gallery .upload-tile").count(),
        0,
      );
      await safe();
      checks.push("Persisted malformed photo metadata is discarded");
    });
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
            "Real public page search, return URLs and persisted browser photo metadata in three engines. Each independent fixture has fresh browser storage. No real customer data, authentication, emails or payments. Stored account data and provider payloads have separate acceptance.",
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
