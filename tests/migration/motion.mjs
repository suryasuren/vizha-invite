import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";

const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const results = [];

for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion,
      });
      await context.addInitScript(() => {
        sessionStorage.setItem("vizha-nav-location-asked", "1");
        window.motionStarts = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (frames, options) {
          window.motionStarts.push({
            id: this.id,
            tag: this.tagName,
            duration: options.duration,
          });
          return animate.call(this, frames, options);
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400)
          errors.push(`${response.status()} ${response.url()}`);
      });
      const visit = async (route) => {
        await page.goto(base + route);
        await page.locator('[data-ready="true"]').waitFor();
      };
      const expectMotion = (count) =>
        assert.equal(count > 0, reducedMotion === "no-preference");
      const activeMotion = async (selector) =>
        page
          .locator(selector)
          .evaluate(
            (element) =>
              element
                .getAnimations()
                .filter((animation) => animation.id === "vizha-view").length,
          );
      const check = async (title, run) => {
        errors.length = 0;
        try {
          await run();
          await page.waitForTimeout(260);
          assert.equal(
            await page.evaluate(
              () =>
                document.getAnimations().filter((a) => a.id === "vizha-view")
                  .length,
            ),
            0,
          );
          assert.deepEqual(errors, []);
          results.push({ browser: name, reducedMotion, title, status: "PASS" });
        } catch (error) {
          results.push({
            browser: name,
            reducedMotion,
            title,
            status: "FAIL",
            error: error.stack,
            errors: [...errors],
          });
        }
        console.log(results.at(-1).status, name, reducedMotion, title);
      };

      await check(
        "rapid catalogue switches retain cards, focus and the final selection",
        async () => {
          await visit("/e-invitations/");
          const state = await page.evaluate(() => {
            const first = document.querySelector(
              "#product-grid [data-product]",
            );
            const grid = document.querySelector("#product-grid");
            const top = grid.getBoundingClientRect().top;
            const start = performance.now();
            for (let i = 0; i < 12; i++) {
              document.querySelector('[data-filter="engagement"]').click();
              document.querySelector('[data-filter="wedding"]').click();
            }
            document.querySelector('[data-filter="all"]').click();
            return {
              retained:
                first ===
                document.querySelector(
                  `#product-grid [data-product="${first.dataset.product}"]`,
                ),
              topStable: grid.getBoundingClientRect().top === top,
              selected: document.querySelector(
                '[data-filter][aria-selected="true"]',
              ).dataset.filter,
              active: grid
                .getAnimations()
                .filter((a) => a.id === "vizha-view" && a.playState !== "idle")
                .length,
              durationMs: performance.now() - start,
            };
          });
          assert(state.retained && state.topStable);
          assert.equal(state.selected, "all");
          assert(state.active <= 1);
          expectMotion(state.active);
          await page.locator('[data-filter="all"]').focus();
          await page.keyboard.press("End");
          assert.equal(
            await page
              .locator('[data-filter="celebrations"]')
              .getAttribute("aria-selected"),
            "true",
          );
          assert(
            await page
              .locator('[data-filter="celebrations"]')
              .evaluate((el) => el === document.activeElement),
          );
          await page.waitForTimeout(240);
          assert.equal(
            await page
              .locator("#product-grid")
              .evaluate((el) => getComputedStyle(el).opacity),
            "1",
          );
          results.push({
            browser: name,
            reducedMotion,
            title: "25 synchronous filter changes",
            status: "PASS",
            durationMs: state.durationMs,
          });
        },
      );

      await check(
        "home tabs, format dialogs and preview language use bounded motion",
        async () => {
          await visit("/");
          const count = await page.evaluate(() => {
            document.querySelector('[data-home-occasion="wedding"]').click();
            return document
              .querySelector("#featured-rail")
              .getAnimations()
              .filter((a) => a.id === "vizha-view").length;
          });
          expectMotion(count);
          await page.locator('.vz-nav [data-info="printed"]').click();
          assert(
            await page.locator("#content-dialog").evaluate((el) => el.open),
          );
          assert.match(
            await page.locator("#dialog-content").innerText(),
            /Printed cards/,
          );
          await page.keyboard.press("Escape");
          await page.locator("[data-rail-open]").first().click();
          const preview = await page.evaluate(() => {
            for (const language of ["en", "ta", "hi", "en"])
              document
                .querySelector(`[data-preview-language="${language}"]`)
                .click();
            return {
              language:
                document.querySelector("#content-dialog").dataset
                  .invitationLanguage,
              animations: document
                .querySelector("#dialog-content")
                .getAnimations()
                .filter((a) => a.id === "vizha-view" && a.playState !== "idle")
                .length,
            };
          });
          assert.equal(preview.language, "en");
          expectMotion(preview.animations);
          assert(preview.animations <= 1);
          await page.keyboard.press("Escape");
        },
      );

      await check(
        "login tabs preserve input and keyboard selection",
        async () => {
          await visit("/login/");
          await page.locator("#email").fill("motion@example.com");
          const count = await page.evaluate(() => {
            document.querySelector('[data-mode="create"]').click();
            return document
              .querySelector("#auth-panel")
              .getAnimations()
              .filter((a) => a.id === "vizha-view").length;
          });
          expectMotion(count);
          await page.locator('[data-mode="create"]').focus();
          await page.keyboard.press("ArrowLeft");
          assert.equal(
            await page
              .locator('[data-mode="login"]')
              .getAttribute("aria-selected"),
            "true",
          );
          assert.equal(
            await page.locator("#email").inputValue(),
            "motion@example.com",
          );
        },
      );

      await check(
        "account tabs preserve history and focus without forced scroll resets",
        async () => {
          await visit("/account/");
          await page.locator('[data-view="settings"]').click();
          await page
            .locator('[data-panel="settings"]')
            .waitFor({ state: "visible" });
          expectMotion(
            await page.evaluate(
              () =>
                window.motionStarts.filter((s) => s.duration === 180).length,
            ),
          );
          assert(
            await page
              .locator("#page-title")
              .evaluate((el) => el === document.activeElement),
          );
          await page.goBack();
          await page
            .locator('[data-panel="overview"]')
            .waitFor({ state: "visible" });
        },
      );

      await check(
        "studio tool changes keep the canvas and interrupt earlier motion",
        async () => {
          await visit("/studio/?design=1101&language=ta");
          await page.locator('#workspace[aria-busy="false"]').waitFor();
          const state = await page.evaluate(() => {
            const card = document.querySelector("#stage .studio-card");
            for (const tab of ["photos", "qr", "add", "text"])
              document
                .querySelector(`.studio-tabs [data-tab="${tab}"]`)
                .click();
            return {
              retained:
                card !== null &&
                card === document.querySelector("#stage .studio-card"),
              active: document
                .querySelector("#text-panel")
                .getAnimations()
                .filter((a) => a.id === "vizha-view").length,
              visible: !document.querySelector("#text-panel").hidden,
            };
          });
          assert(state.retained && state.visible);
          expectMotion(state.active);
        },
      );

      await check(
        "route navigation keeps one document and honors live motion preference changes",
        async () => {
          await visit("/");
          await page.evaluate(() => {
            window.documentMarker = "same-document";
            window.motionStarts = [];
          });
          await page.locator(".vz-nav a").first().click();
          await page.waitForURL("**/e-invitations/");
          await page.locator('[data-ready="true"]').waitFor();
          assert.equal(
            await page.evaluate(() => window.documentMarker),
            "same-document",
          );
          expectMotion(
            await page.evaluate(
              () =>
                window.motionStarts.filter(
                  (s) => s.tag === "MAIN" && s.duration === 220,
                ).length,
            ),
          );
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.evaluate(() =>
            document.querySelector('[data-filter="engagement"]').click(),
          );
          assert.equal(await activeMotion("#product-grid"), 0);
        },
      );
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
await mkdir("performance-results", { recursive: true });
await writeFile(
  "performance-results/motion.json",
  JSON.stringify(results, null, 2),
);
if (results.some((r) => r.status !== "PASS")) process.exitCode = 1;
