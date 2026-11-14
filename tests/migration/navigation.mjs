import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const results = [];
await mkdir("performance-results", { recursive: true });
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  await context.addInitScript(() =>
    sessionStorage.setItem("vizha-nav-location-asked", "1"),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  let errors = [];
  page.on("response", (response) => {
    if (response.status() >= 400)
      errors.push(response.status() + " " + response.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error")
      errors.push(message.text() + " " + JSON.stringify(message.location()));
  });
  const ready = () => page.locator('[data-ready="true"]').waitFor();
  async function check(title, run) {
    errors = [];
    try {
      await run();
      assert.deepEqual(errors, []);
      results.push({ browser: name, title, status: "PASS" });
    } catch (error) {
      results.push({
        browser: name,
        title,
        status: "FAIL",
        error: error.stack,
        errors,
      });
    }
    console.log(
      results.at(-1).status,
      name,
      title,
      results.at(-1).error?.split("\n")[0] || "",
    );
    await writeFile(
      "performance-results/next-navigation.json",
      JSON.stringify(results, null, 2),
    );
  }
  try {
    await check(
      "navigation, repeated previews, CSS isolation and browser history preserve one document",
      async () => {
        await page.goto(base);
        await ready();
        const marker = await page.evaluate(
          () => (window.navigationMarker = Math.random()),
        );
        const sharedStyles = await page
          .locator('link[rel="stylesheet"][href^="/_next/"]')
          .evaluateAll((nodes) =>
            nodes.map((node) => new URL(node.href).pathname),
          );
        // Next may split shared root and shell styles into separate chunks.
        assert(sharedStyles.length > 0);
        assert.equal(new Set(sharedStyles).size, sharedStyles.length);
        for (let i = 0; i < 3; i++) {
          await page.locator(".vz-nav a").first().click();
          await page.waitForURL("**/e-invitations/");
          await ready();
          assert.equal(new URL(page.url()).pathname, "/e-invitations/");
          await page.locator("[data-preview]").first().click();
          assert(
            await page
              .locator("#content-dialog")
              .evaluate((dialog) => dialog.open),
          );
          await page.keyboard.press("Escape");
          await page.locator(".brand").click();
          await page.waitForURL(base + "/");
          await ready();
        }
        await page.locator(".account-action").click();
        await page.waitForURL("**/login/");
        await ready();
        assert.equal(new URL(page.url()).pathname, "/login/");
        assert.deepEqual(
          await page
            .locator("link[rel=stylesheet]")
            .evaluateAll((nodes) =>
              nodes.map((node) => new URL(node.href).pathname),
            ),
          [
            ...sharedStyles,
            "/assets/fonts.css",
            "/assets/storefront.css",
            "/login/login.css",
          ],
        );
        await page.goBack();
        await page.waitForURL(base + "/");
        await ready();
        assert.equal(new URL(page.url()).pathname, "/");
        assert.equal(
          marker,
          await page.evaluate(() => window.navigationMarker),
        );
        assert.equal(
          await page.evaluate(
            () => performance.getEntriesByType("navigation").length,
          ),
          1,
        );
      },
    );
    await check(
      "catalogue filters survive reload and back/forward navigation",
      async () => {
        await page.goto(base + "/e-invitations/");
        await ready();
        await page.locator("[data-filter=engagement]").click();
        const count = await page.locator(".ec-card").count();
        assert.equal(count, 3);
        await page.reload();
        await ready();
        assert.equal(await page.locator(".ec-card").count(), count);
        await page.locator(".brand").click();
        await page.waitForURL(base + "/");
        await ready();
        await page.goBack();
        await page.waitForURL("**/e-invitations/");
        await ready();
        assert.equal(
          await page
            .locator("[data-filter=engagement]")
            .getAttribute("aria-selected"),
          "true",
        );
        assert.equal(await page.locator(".ec-card").count(), count);
        await page.goForward();
        await page.waitForURL(base + "/");
        await ready();
        assert.equal(new URL(page.url()).pathname, "/");
      },
    );
    await check(
      "studio autosave flushes before client navigation and restores on re-entry",
      async () => {
        await page.goto(base + "/studio/?design=1101&language=ta");
        await ready();
        const marker = await page.evaluate(
          () => (window.navigationMarker = Math.random()),
        );
        await page
          .locator("[data-select]")
          .filter({ hasText: "Name 1" })
          .click();
        const wording = page.locator("[data-prop=text]");
        await wording.fill("Migration draft");
        await page.locator("#back-link").click();
        await page.waitForURL("**/e-invitations/?**");
        await ready();
        assert.equal(
          await page.evaluate(() => typeof window.VizhaEditor),
          "undefined",
        );
        await page.keyboard.press("Escape");
        await page.goBack();
        await page.waitForURL("**/studio/?**");
        await ready();
        assert.equal(
          marker,
          await page.evaluate(() => window.navigationMarker),
        );
        assert(
          await page
            .locator("#canvas-wrap")
            .textContent()
            .then((text) => text.includes("Migration draft")),
        );
        assert.equal(await page.locator("#studio-dialog").count(), 1);
        await page.locator("#preview-button").click();
        assert(
          await page
            .locator("#studio-preview")
            .evaluate((dialog) => dialog.open),
        );
        await page.keyboard.press("Escape");
      },
    );
    await check(
      "studio tools add editable text and QR layers, and undo remains usable",
      async () => {
        await page.goto(base + "/studio/?design=1101&language=en");
        await ready();
        await page.locator("[data-tab=add]").first().click();
        const before = await page.locator("#canvas-wrap [data-layer]").count();
        await page.locator("#add-text").click();
        assert.equal(
          await page.locator("#canvas-wrap [data-layer]").count(),
          before + 1,
        );
        await page.locator("#undo").click();
        assert.equal(
          await page.locator("#canvas-wrap [data-layer]").count(),
          before,
        );
        await page.locator("[data-tab=qr]").first().click();
        await page.locator("#qr-kind").selectOption("text");
        await page
          .locator("#qr-content-fields input, #qr-content-fields textarea")
          .first()
          .fill("Welcome to our celebration");
        await page.locator("#qr-form button[type=submit]").click();
        await page.locator("#qr-insert").click();
        assert.equal(
          await page.locator("#canvas-wrap [data-layer]").count(),
          before + 1,
        );
      },
    );
    await check(
      "failed storage saves block accidental navigation and survive route re-entry",
      async () => {
        await page.goto(base + "/studio/?design=1101&language=ta");
        await ready();
        await page.evaluate(() => {
          window.originalStorageWrite = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (key.startsWith("vizha-studio-v1:"))
              throw new DOMException("Full", "QuotaExceededError");
            return window.originalStorageWrite.call(this, key, value);
          };
        });
        try {
          await page
            .locator("[data-select]")
            .filter({ hasText: "Name 1" })
            .click();
          await page.locator("[data-prop=text]").fill("Unsaved route recovery");
          page.once("dialog", (dialog) => dialog.dismiss());
          await page.locator("#back-link").click();
          assert.equal(new URL(page.url()).pathname, "/studio/");
          assert.match(
            await page.locator("#save-status").textContent(),
            /Not saved/,
          );
          page.once("dialog", (dialog) => dialog.accept());
          await page.locator("#back-link").click();
          await page.waitForURL("**/e-invitations/?**");
          await ready();
          await page.goBack();
          await page.waitForURL("**/studio/?**");
          await ready();
          assert.match(
            await page.locator("#canvas-wrap").textContent(),
            /Unsaved route recovery/,
          );
        } finally {
          await page.evaluate(() => {
            Storage.prototype.setItem = window.originalStorageWrite;
            delete window.originalStorageWrite;
          });
        }
      },
    );
    await check(
      "rapid route changes do not leave duplicate editor dialogs or stale page effects",
      async () => {
        await page.goto(base);
        await ready();
        for (const href of [
          "/studio/?design=1105&language=en",
          "/help/",
          "/account/",
          "/e-invitations/",
          "/",
        ]) {
          await page.evaluate((href) => {
            const link = document.createElement("a");
            link.href = href;
            document.body.append(link);
            link.click();
            link.remove();
          }, href);
          await page.waitForURL(base + href);
          await ready();
        }
        assert.equal(await page.locator("#studio-dialog").count(), 0);
        assert.equal(await page.locator("#content-dialog").count(), 1);
        assert.equal(await page.locator("#menu-dialog").count(), 1);
        assert(
          !(await page
            .locator("body")
            .evaluate(
              (body) =>
                body.classList.contains("studio-page") ||
                body.classList.contains("dialog-open"),
            )),
        );
        await page.keyboard.press("Control+k");
        assert.equal(await page.locator("#invitation-search").count(), 1);
        await page.keyboard.press("Escape");
      },
    );
  } finally {
    await context.close();
    await browser.close();
  }
}
await writeFile(
  "performance-results/next-navigation.json",
  JSON.stringify(results, null, 2),
);
if (results.some((result) => result.status !== "PASS")) process.exitCode = 1;
