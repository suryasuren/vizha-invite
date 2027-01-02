import styleBundles from "../../src/lib/style-bundles.json" with { type: "json" };
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { watchBrowserErrors } from "../helpers/browser-errors.mjs";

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
  const errors = [];
  const failedRequests = [];
  page.on("requestfailed", (request) => {
    const headers = request.headers();
    failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
      type: request.resourceType(),
      document: page.url(),
      navigation: request.isNavigationRequest(),
      prefetch: headers["next-router-prefetch"] || null,
      rsc: headers.rsc || null,
    });
  });
  const flushErrors = watchBrowserErrors(page, base, errors);
  const ready = () => page.locator('[data-ready="true"]').waitFor();
  async function check(title, run) {
    errors.length = 0;
    failedRequests.length = 0;
    try {
      await run();
      await flushErrors();
      assert.deepEqual(errors, []);
      results.push({ browser: name, title, status: "PASS" });
    } catch (error) {
      await flushErrors();
      results.push({
        browser: name,
        title,
        status: "FAIL",
        error: error.stack,
        errors: [...errors],
        failedRequests: [...failedRequests],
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
      "an occasion link opens with its tab selected from the first frame",
      async () => {
        await page.goto(base + "/");
        await ready();
        const link = page.locator(
          'a.vz-occasion[href="/e-invitations/?occasion=birthday"]',
        );
        await link.scrollIntoViewIfNeeded();
        await page.evaluate(() => {
          window.occasionFrames = [];
          const watch = () => {
            const tab = document.querySelector(
              '.filter-tabs [aria-selected="true"]',
            );
            if (tab) window.occasionFrames.push(tab.id);
            if (window.occasionFrames.length < 30) requestAnimationFrame(watch);
          };
          requestAnimationFrame(watch);
        });
        await link.click();
        await page.waitForURL("**/e-invitations/?occasion=birthday");
        await ready();
        await page.waitForFunction(() => window.occasionFrames.length >= 30);
        const frames = await page.evaluate(() => window.occasionFrames);
        assert.deepEqual([...new Set(frames)], ["tab-birthday"]);
        const html = await (
          await fetch(base + "/e-invitations/?occasion=wedding")
        ).text();
        assert.match(html, /id="tab-wedding" role="tab" aria-selected="true"/);
        assert.match(
          html,
          /id="product-grid"[^>]*aria-labelledby="tab-wedding"/,
        );
      },
    );
    await check(
      "browser data clearing respects cancellation and removes only Vizha storage",
      async () => {
        await page.goto(base + "/privacy/");
        await ready();
        await page.evaluate(() => {
          localStorage.setItem("vizha-cleanup-fixture", "private fixture");
          localStorage.setItem("vow-and-bloom-fixture", "legacy fixture");
          localStorage.setItem("unrelated-fixture", "retain");
          sessionStorage.setItem("vizha-cleanup-fixture", "private fixture");
          sessionStorage.setItem("unrelated-fixture", "retain");
        });
        page.once("dialog", (dialog) => dialog.dismiss());
        await page.locator("[data-clear-local]").click();
        assert.equal(
          await page.evaluate(() =>
            localStorage.getItem("vizha-cleanup-fixture"),
          ),
          "private fixture",
        );
        const block = await context.newPage();
        try {
          await block.goto(base + "/help/");
          await block.locator('[data-ready="true"]').waitFor();
          await block.evaluate(
            () =>
              new Promise((resolve, reject) => {
                const request = indexedDB.open("vizha-studio-library", 1);
                request.onsuccess = () => {
                  window.cleanupFixtureDatabase = request.result;
                  resolve();
                };
                request.onerror = () => reject(request.error);
              }),
          );
          page.once("dialog", (dialog) => dialog.accept());
          await page.locator("[data-clear-local]").click();
          await page.waitForFunction(() =>
            document
              .querySelector(".ip-clear-status")
              ?.textContent.includes("Close other Vizha tabs"),
          );
          assert(await page.locator("[data-clear-local]").isDisabled());
          await block.evaluate(() => window.cleanupFixtureDatabase.close());
          await page.waitForFunction(() =>
            document
              .querySelector(".ip-clear-status")
              ?.textContent.startsWith("Done."),
          );
          assert(!(await page.locator("[data-clear-local]").isDisabled()));
          assert.deepEqual(
            await page.evaluate(() => ({
              local: localStorage.getItem("vizha-cleanup-fixture"),
              legacy: localStorage.getItem("vow-and-bloom-fixture"),
              session: sessionStorage.getItem("vizha-cleanup-fixture"),
              otherLocal: localStorage.getItem("unrelated-fixture"),
              otherSession: sessionStorage.getItem("unrelated-fixture"),
            })),
            {
              local: null,
              legacy: null,
              session: null,
              otherLocal: "retain",
              otherSession: "retain",
            },
          );
        } finally {
          await block.close();
        }
        await page.locator('.vz-footer a[href="/help/"]').click();
        await page.waitForURL(base + "/help/");
        await ready();
        assert((await page.locator(".ip-q").count()) > 0);
      },
    );
    await check(
      "cart refresh, repeated previews, CSS isolation and browser history preserve one document",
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
        assert(sharedStyles.length > 0);
        assert.equal(new Set(sharedStyles).size, sharedStyles.length);
        await page.evaluate(() => document.fonts.ready);
        assert.equal(
          await page.evaluate(() =>
            [...document.fonts].some(
              (font) => font.family === "Manrope" && font.status === "loaded",
            ),
          ),
          true,
        );
        for (let i = 0; i < 3; i++) {
          await page.locator(".vh-invite-primary").click();
          await page.waitForURL("**/e-invitations/");
          await ready();
          assert.equal(new URL(page.url()).pathname, "/e-invitations/");
          await page.locator("[data-preview]").first().click();
          await page.locator("#content-dialog[open]").waitFor();
          await page.keyboard.press("Escape");
          await page.locator(".brand").click();
          await page.waitForURL(base + "/");
          await ready();
        }
        await page.locator(".account-action").click();
        await page.waitForURL((url) => url.pathname === "/login/");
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
            ...styleBundles["/assets/storefront.css|/login/login.css"],
          ],
        );
        await page.goBack();
        await page.waitForURL(base + "/");
        await ready();
        assert.equal(new URL(page.url()).pathname, "/");

        const bundle = page.locator(
          'link[rel="stylesheet"][href^="/assets/style-bundles/"]',
        );
        const checkBundle = async (route) => {
          // History changes the URL before React commits the destination.
          await page
            .locator(`body[data-page="${route}"] [data-ready=true]`)
            .waitFor();
          assert.equal(await bundle.count(), 1);
          assert(
            (await bundle.getAttribute("href")).startsWith(
              "/assets/style-bundles/" + route + "-",
            ),
          );
        };
        await checkBundle("home");
        await page.locator(".cart-action").click();
        await page.waitForURL(base + "/cart/");
        await checkBundle("cart");
        // A full page reload would discard the old React tree and mask the bug.
        const refresh = page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/cart/" &&
            response.request().headers().rsc === "1",
        );
        await page.evaluate(() => window.next.router.refresh());
        await (await refresh).finished();
        await page.goBack();
        await page.waitForURL(base + "/");
        await checkBundle("home");
        await page.goForward();
        await page.waitForURL(base + "/cart/");
        await checkBundle("cart");
        await page.goBack();
        await page.waitForURL(base + "/");
        await checkBundle("home");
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
      "catalogue filters survive a website language change, reload and back/forward navigation",
      async () => {
        await page.goto(base + "/e-invitations/");
        await ready();
        for (const parent of [".vz-header", ".vz-menu"]) {
          const switcher = page.locator(parent + " .vz-site-language");
          const spacing = await switcher.evaluate((label) => {
            const trigger = getComputedStyle(label.querySelector("button"));
            const globe = getComputedStyle(label.querySelector("svg"));
            const arrow = getComputedStyle(label, "::after");
            return {
              left:
                parseFloat(trigger.paddingLeft) -
                parseFloat(globe.left) -
                parseFloat(globe.width),
              right:
                parseFloat(trigger.paddingRight) -
                parseFloat(arrow.right) -
                parseFloat(arrow.width),
              border: trigger.borderLeftWidth,
            };
          });
          assert(spacing.left >= 4 && spacing.right >= 4, parent);
          assert.equal(spacing.border, "0px");
        }
        await page.locator("[data-filter=engagement]").click();
        const count = await page.locator(".ec-card").count();
        assert.equal(count, 0);
        assert.equal(
          await page.locator("#product-grid .empty-state").isVisible(),
          true,
        );
        // Changing the website language reloads this same filtered catalogue.
        const picker = page.locator(".vz-header .vz-site-language");
        const trigger = picker.getByRole("button");
        const bounds = await picker.boundingBox();
        await trigger.press("ArrowDown");
        assert.equal(await picker.getByRole("option").count(), 6);
        assert.deepEqual(await picker.boundingBox(), bounds);
        assert.equal(
          await trigger.evaluate((el) => getComputedStyle(el).backgroundImage),
          "none",
        );
        await page.keyboard.press("Escape");
        assert(await trigger.evaluate((el) => el === document.activeElement));
        try {
          await page.setViewportSize({ width: 390, height: 720 });
          await page.locator(".menu-toggle").click();
          const drawer = page.locator(".vz-menu .vz-site-language");
          await drawer.getByRole("button").click();
          await page.keyboard.press("Escape");
          assert(await drawer.isVisible());
          await drawer.getByRole("button").click();
          await Promise.all([
            page.waitForEvent("load"),
            drawer.getByRole("option", { name: "தமிழ்" }).click(),
          ]);
          await ready();
          assert.equal(
            await page.locator(".vz-header").getAttribute("data-site-language"),
            "ta",
          );
        } finally {
          await context.clearCookies({ name: "vizha-site-language" });
          await page.setViewportSize({ width: 1440, height: 900 });
        }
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
        await page.goto(base + "/studio/?design=1&language=ta");
        await ready();
        await page.locator("[data-tab=layers]").first().click();
        const marker = await page.evaluate(
          () => (window.navigationMarker = Math.random()),
        );
        await page
          .locator("[data-select]")
          .filter({ hasText: "Groom’s name" })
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
        await page.goto(base + "/studio/?design=1&language=en");
        await ready();
        await page.locator("[data-tab=insert]").first().click();
        await page.locator("[data-tab=text]").first().click();
        const before = await page.locator("#canvas-wrap [data-layer]").count();
        await page.locator('[data-text-quick="heading"]').click();
        await page.waitForFunction(
          (count) =>
            document.querySelectorAll("#canvas-wrap [data-layer]").length ===
            count,
          before + 1,
        );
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
        await page.goto(base + "/studio/?design=1&language=ta");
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
          await page.locator("[data-tab=layers]").first().click();
          await page
            .locator("[data-select]")
            .filter({ hasText: "Groom’s name" })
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
          "/studio/?design=1&language=en",
          "/help/",
          "/login/",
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
