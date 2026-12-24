import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";
import { watchBrowserErrors } from "../helpers/browser-errors.mjs";
import { authenticateTestContext } from "../helpers/test-auth.ts";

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
          const animation = animate.call(this, frames, options);
          window.motionStarts.push({
            id: this.id,
            tag: this.tagName,
            duration: options.duration,
            get animationId() {
              return animation.id;
            },
            get endTime() {
              return (
                animation.effect.getComputedTiming().endTime /
                animation.playbackRate
              );
            },
          });
          return animation;
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      watchBrowserErrors(page, base, errors);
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
          const durations = await page.evaluate(() =>
            window.motionStarts
              .filter((motion) =>
                ["vizha-view", "vizha-tab-indicator"].includes(
                  motion.animationId,
                ),
              )
              .map((motion) => ({
                duration: motion.duration,
                endTime: motion.endTime,
              })),
          );
          assert(
            durations.every(
              ({ duration, endTime }) =>
                duration > 0 &&
                duration <= 220 &&
                endTime > 0 &&
                endTime <= 220,
            ),
          );
          await page.waitForFunction(
            () =>
              !document
                .getAnimations()
                .some((animation) =>
                  ["vizha-view", "vizha-tab-indicator"].includes(animation.id),
                ),
            null,
            { timeout: 2000 },
          );
          assert.equal(
            await page.evaluate(
              () =>
                document
                  .getAnimations()
                  .filter((a) =>
                    ["vizha-view", "vizha-tab-indicator"].includes(a.id),
                  ).length,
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
            remainingMotion: await page.evaluate(() =>
              document
                .getAnimations()
                .filter((a) =>
                  ["vizha-view", "vizha-tab-indicator"].includes(a.id),
                )
                .map((a) => ({
                  id: a.id,
                  target: a.effect?.target?.id,
                  playState: a.playState,
                  pending: a.pending,
                  startTime: a.startTime,
                  currentTime: a.currentTime,
                  timelineTime: a.timeline?.currentTime,
                  timing: a.effect?.getComputedTiming(),
                })),
            ),
          });
        }
        console.log(
          results.at(-1).status,
          name,
          reducedMotion,
          title,
          results.at(-1).error || "",
        );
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
              .locator('[data-filter="manjal-neerattu-vizha"]')
              .getAttribute("aria-selected"),
            "true",
          );
          assert(
            await page
              .locator('[data-filter="manjal-neerattu-vizha"]')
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
        "catalogue pill retargets continuously and stays aligned on mobile",
        async () => {
          await visit("/e-invitations/");
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(60);
          const state = await page.evaluate(async () => {
            const pill = document.querySelector(".ec-tab-indicator");
            const wedding = document.querySelector('[data-filter="wedding"]');
            const celebrations = document.querySelector(
              '[data-filter="manjal-neerattu-vizha"]',
            );
            wedding.click();
            const animation = pill.getAnimations()[0];
            if (animation) {
              animation.pause();
              animation.currentTime = 100;
            }
            const halfway = pill.getBoundingClientRect();
            celebrations.click();
            const restarted = pill.getBoundingClientRect();
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
            return {
              animated: !!animation,
              continuous:
                Math.abs(halfway.left - restarted.left) < 1 &&
                Math.abs(halfway.width - restarted.width) < 1,
              animations: pill.getAnimations().length,
            };
          });
          expectMotion(Number(state.animated));
          assert(state.animations <= 1);
          expectMotion(state.animations);
          if (reducedMotion === "no-preference") assert(state.continuous);
          const assertAligned = async () => {
            const aligned = await page.evaluate(() => {
              const pill = document
                .querySelector(".ec-tab-indicator")
                .getBoundingClientRect();
              const active = document
                .querySelector('.filter-tabs [aria-selected="true"]')
                .getBoundingClientRect();
              return ["left", "top", "width", "height"].every(
                (key) => Math.abs(pill[key] - active[key]) < 1,
              );
            });
            assert(aligned, "Active pill must match the selected tab");
          };
          await page.waitForTimeout(240);
          await assertAligned();
          await page.setViewportSize({ width: 390, height: 844 });
          await page.waitForTimeout(100);
          await assertAligned();
          await page.locator('[data-filter="wedding"]').click();
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.waitForTimeout(40);
          await assertAligned();
          assert.equal(
            await page
              .locator(".ec-tab-indicator")
              .evaluate((element) => element.getAnimations().length),
            0,
          );
          assert(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
          await page.emulateMedia({ reducedMotion });
          await page.setViewportSize({ width: 1440, height: 900 });
        },
      );

      await check(
        "home tabs use bounded motion and preview language switches keep the panel stable",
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
          await page.locator("[data-rail-open]").first().click();
          await page
            .locator('#content-dialog[open][data-view="preview"]')
            .waitFor();
          const preview = await page.evaluate(async () => {
            const tab = document.querySelector(
              '[data-preview-language][aria-selected="false"]',
            );
            if (!tab) throw new Error("Expected a multilingual design");
            tab.click();
            await new Promise(requestAnimationFrame);
            tab.click();
            return {
              expected: tab.dataset.previewLanguage,
              retainedFocus: tab === document.activeElement,
              language:
                document.querySelector("#content-dialog").dataset
                  .invitationLanguage,
              animations: document
                .querySelector(".invitation-dialog-panel")
                .getAnimations()
                .filter((a) => a.id === "vizha-view" && a.playState !== "idle")
                .length,
            };
          });
          assert.equal(preview.language, preview.expected);
          assert.equal(preview.retainedFocus, true);
          assert.equal(preview.animations, 0);
          await page.keyboard.press("Escape");
        },
      );

      await check(
        "login email steps preserve input and focus (delivery response fixture)",
        async () => {
          await page.route(
            "**/api/auth/email-otp/send-verification-otp/",
            (route) =>
              route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({ ok: true, expiresIn: 300 }),
              }),
          );
          await visit("/login/");
          await page.locator("#email").fill("motion@example.com");
          await page.evaluate(() => {
            window.motionStarts = [];
            document.querySelector("#auth-form").requestSubmit();
          });
          await page.locator("#verification-step").waitFor();
          const count = await page.evaluate(
            () =>
              window.motionStarts.filter((motion) => motion.id === "auth-panel")
                .length,
          );
          expectMotion(count);
          await page.locator("#change-email").click();
          assert.equal(
            await page.evaluate(() => document.activeElement.id),
            "email",
          );
          assert.equal(
            await page.locator("#email").inputValue(),
            "motion@example.com",
          );
          await page.unroute("**/api/auth/email-otp/send-verification-otp/");
        },
      );

      await check(
        "account tabs preserve history and focus without forced scroll resets",
        async () => {
          try {
            await authenticateTestContext(context, base);
            await visit("/account/");
            await page.locator('[data-view="saved"]').click();
            await page
              .locator('[data-panel="saved"]')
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
              .locator('[data-panel="profile"]')
              .waitFor({ state: "visible" });
            await page.locator('[data-view="orders"]').click();
            await page.locator('[data-order-filter="paid"]:enabled').waitFor();
            const indicator = page.locator(".order-filter-indicator");
            await indicator.waitFor();
            const movement = await indicator.evaluate((pill) => {
              const choose = (status) =>
                document
                  .querySelector(`[data-order-filter="${status}"]`)
                  .click();
              choose("cancelled");
              const animation = pill.getAnimations()[0];
              if (animation) {
                animation.pause();
                animation.currentTime = 80;
              }
              const middle = pill.getBoundingClientRect();
              choose("paid");
              const next = pill.getBoundingClientRect();
              return {
                count: pill.getAnimations().length,
                jump: Math.abs(next.left - middle.left),
              };
            });
            expectMotion(movement.count);
            if (movement.count) assert(movement.jump < 1);
            await page.locator('#account-orders[aria-busy="false"]').waitFor();
            const aligned = async () => {
              await page.waitForFunction(() => {
                const pill = document.querySelector(".order-filter-indicator");
                const selected = document.querySelector(
                  '[data-order-filter][aria-pressed="true"]',
                );
                const a = pill.getBoundingClientRect();
                const b = selected.getBoundingClientRect();
                return (
                  !pill.getAnimations().length &&
                  ["x", "y", "width", "height"].every(
                    (key) => Math.abs(a[key] - b[key]) < 1,
                  )
                );
              });
            };
            await aligned();
            await page.setViewportSize({ width: 320, height: 844 });
            await page.locator('[data-order-filter="failed"]').click();
            await aligned();
            await page.locator('#account-orders[aria-busy="false"]').waitFor();
          } finally {
            await page.setViewportSize({ width: 1440, height: 900 });
            await context.clearCookies();
          }
        },
      );

      await check(
        "studio tool changes keep the canvas and interrupt earlier motion",
        async () => {
          await visit("/studio/?design=1&language=ta");
          await page.locator('#workspace[aria-busy="false"]').waitFor();
          await page.locator('[data-tab="insert"]').click();
          const state = await page.evaluate(() => {
            const card = document.querySelector("#stage .studio-card");
            for (const tab of ["photos", "qr", "add", "text"])
              document.querySelector(`#add-tools [data-tab="${tab}"]`).click();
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
          await page.locator(".vh-invite-primary").click();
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
          await page.waitForFunction(
            () =>
              matchMedia("(prefers-reduced-motion: reduce)").matches &&
              !document
                .getAnimations()
                .some((animation) =>
                  ["vizha-view", "vizha-tab-indicator"].includes(animation.id),
                ),
          );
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
