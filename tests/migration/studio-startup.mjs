import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { writeFile } from "node:fs/promises";
const origin = process.env.AUDIT_URL;
assert.equal(new URL(origin).hostname, "127.0.0.1");
const product = (
  await (await fetch(origin + "/api/storefront/catalogue/?design=1")).json()
).products[0];
const results = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    for (const test of [
      "fresh",
      "custom",
      "corrupt",
      "blocked",
      "cart-edit",
      "saved-project",
      "navigate-away",
      "module-failure",
      "timeout",
      "font-timeout",
    ]) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      let release;
      let held = false;
      let recovering = false;
      const gate = new Promise((r) => (release = r)),
        errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      try {
        const custom = structuredClone(product.templateDocument);
        custom.layers = [
          {
            ...custom.layers.find((l) => l.type === "image" && !l.qr),
            id: "custom-art",
            x: 34,
          },
        ];
        custom.background = "#123456";
        custom.pages = [];
        await page.addInitScript(
          ({ test, custom }) => {
            sessionStorage.setItem("vizha-nav-location-asked", "1");
            if (test === "custom")
              localStorage.setItem(
                "vizha-studio-v1:1:ta",
                JSON.stringify(custom),
              );
            if (test === "corrupt")
              localStorage.setItem("vizha-studio-v1:1:ta", "{broken");
            if (test === "blocked")
              Object.defineProperty(window, "localStorage", {
                get() {
                  throw new DOMException("Blocked for test", "SecurityError");
                },
              });
          },
          { test, custom },
        );
        await page.route("**/_next/static/chunks/*.js", async (route) => {
          const response = await route.fetch();
          const body = await response.text();
          if (
            body.includes("Your design, your way") &&
            test !== "font-timeout"
          ) {
            held = true;
            await gate;
            if (test === "module-failure" && !recovering) {
              return route.abort("failed");
            }
          }
          await route.fulfill({ response, body });
        });
        if (test === "font-timeout") {
          await page.route(
            /\/assets\/[^?]*\/tamil-(400|600|700)\.woff2(?:\?.*)?$/,
            async (route) => {
              held = true;
              await gate;
              await route.continue();
            },
          );
        }
        const start = Date.now();
        await page.goto(
          origin +
            "/studio/?design=1&language=ta" +
            (test === "cart-edit"
              ? "&edit=unavailable"
              : test === "saved-project"
                ? "&project=unavailable"
                : ""),
          { waitUntil: "domcontentloaded" },
        );
        await page.waitForFunction(
          () =>
            document.querySelector("#canvas-wrap") &&
            document.querySelector("#workspace"),
        );
        for (let i = 0; i < 100 && !held; i++) await page.waitForTimeout(50);
        assert(held, "The intended editor or font resource must be delayed");
        if (
          [
            "fresh",
            "custom",
            "navigate-away",
            "module-failure",
            "timeout",
            "font-timeout",
          ].includes(test)
        ) {
          await page.locator("#canvas-wrap .studio-card img").first().waitFor();
          assert.equal(
            await page.locator("#canvas-wrap").evaluate((el) => el.inert),
            true,
          );
          assert.equal(
            await page.locator("#workspace").getAttribute("aria-busy"),
            "true",
          );
          assert.equal(
            await page.locator("#preview-button").isDisabled(),
            true,
          );
          assert.equal(
            await page
              .locator("#canvas-wrap .studio-card [data-layer]")
              .count(),
            1,
          );
          if (test === "custom")
            assert.equal(
              await page
                .locator('#canvas-wrap [data-layer="custom-art"]')
                .count(),
              1,
            );
        } else {
          await page.waitForTimeout(100);
          assert.equal(
            await page.locator("#canvas-wrap .studio-card").count(),
            0,
            "Unavailable draft and account edits must not show a default",
          );
        }
        const previewMs = Date.now() - start;
        if (test === "navigate-away") {
          await page.locator(".studio-brand").click();
          await page.waitForURL(origin + "/", { waitUntil: "commit" });
          release();
          await page.locator('[data-ready="true"]').waitFor();
          assert.equal(await page.locator("#canvas-wrap").count(), 0);
        } else {
          if (test === "timeout" || test === "font-timeout") {
            await page
              .getByRole("button", { name: "Try again", exact: true })
              .waitFor({ timeout: 22000 });
            assert.equal(
              await page.locator("#canvas-wrap .studio-card").count(),
              0,
            );
          }
          release();
          if (["module-failure", "timeout", "font-timeout"].includes(test)) {
            await page
              .getByRole("button", { name: "Try again", exact: true })
              .waitFor();
            assert.equal(
              await page.locator("#canvas-wrap .studio-card").count(),
              0,
            );
            assert.equal(await page.locator('[data-ready="true"]').count(), 0);
            await page.waitForTimeout(200);
            assert.equal(
              await page.locator("#canvas-wrap .studio-card").count(),
              0,
            );
            assert.equal(
              await page.evaluate(() =>
                localStorage.getItem("vizha-studio-v1:1:ta"),
              ),
              null,
              "Disposed startup must not persist a late draft",
            );
            recovering = true;
            await page
              .getByRole("button", { name: "Try again", exact: true })
              .click();
            await page.locator('[data-ready="true"]').waitFor();
            assert.equal(
              await page.locator("#preview-button").isDisabled(),
              false,
            );
          } else {
            await page.locator('[data-ready="true"]').waitFor();
            assert.equal(
              await page.locator("#canvas-wrap").evaluate((el) => el.inert),
              false,
            );
            if (test === "custom") {
              assert.equal(
                await page
                  .locator('#canvas-wrap [data-layer="custom-art"]')
                  .count(),
                1,
              );
              const saved = await page.evaluate(() =>
                JSON.parse(localStorage.getItem("vizha-studio-v1:1:ta")),
              );
              assert.equal(saved.background, "#123456");
              assert.equal(saved.layers[0].x, 34);
            }
            if (test === "corrupt")
              assert.equal(
                await page.evaluate(() =>
                  localStorage.getItem("vizha-studio-v1:1:ta"),
                ),
                "{broken",
              );
          }
        }
        assert.deepEqual(errors, []);
        results.push({
          browser: name,
          test,
          status: "PASS",
          previewMs,
          readyMs: Date.now() - start,
        });
      } catch (error) {
        results.push({
          browser: name,
          test,
          status: "FAIL",
          error: error.stack,
          url: page.url(),
          dom: await page
            .evaluate(() => ({
              state: document.readyState,
              html: document
                .querySelector("#canvas-wrap")
                ?.innerHTML.slice(0, 300),
              inert: document.querySelector("#canvas-wrap")?.inert,
              rect: document
                .querySelector("#canvas-wrap")
                ?.getBoundingClientRect()
                .toJSON(),
              error: document.querySelector("[role=alert]")?.textContent,
            }))
            .catch((e) => e.message),
        });
        throw error;
      } finally {
        release?.();
        await context.close();
        await writeFile(
          "performance-results/studio-startup.json",
          JSON.stringify(results, null, 2) + "\n",
        );
        console.log(JSON.stringify(results.at(-1)));
      }
    }
  } finally {
    await browser.close();
  }
}
