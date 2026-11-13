import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url);
const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
await mkdir("performance-results", { recursive: true });
const results = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  await context.addInitScript(() =>
    sessionStorage.setItem("vizha-nav-location-asked", "1"),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const ready = () => page.locator("[data-ready=true]").waitFor();
  const check = async (title, fn) => {
    try {
      await fn();
      results.push({ browser: name, title, status: "PASS" });
    } catch (error) {
      results.push({
        browser: name,
        title,
        status: "FAIL",
        error: error.stack,
      });
    }
    console.log(
      results.at(-1).status,
      name,
      title,
      results.at(-1).error?.split("\n")[0] || "",
    );
  };
  try {
    await check("dedicated empty cart and header navigation", async () => {
      await page.goto(`${base}/e-invitations/`);
      await ready();
      await page
        .getByRole("link", { name: "Shopping bag", exact: true })
        .click();
      await page.waitForURL("**/cart/");
      await ready();
      assert.equal(await page.locator("#content-dialog[open]").count(), 0);
      assert(await page.locator(".cart-empty").isVisible());
      assert.equal(await page.locator("#cart-layout").isVisible(), false);
    });
    await check(
      "saved invitation, exclusive GST and real guest validation",
      async () => {
        await page.locator(".cart-empty a").click();
        await page.waitForURL("**/e-invitations/");
        await ready();
        await page.locator('[data-preview="1216"]').first().click();
        await page.locator('[data-preview-language="en"]').click();
        await page.locator("[data-personalize]").first().click();
        await page.locator("#quick-person-0").fill("Ananya");
        await page.locator("[data-quick-add]").click();
        await page.locator('[data-cart-state="saved"]').waitFor();
        assert.equal(new URL(page.url()).pathname, "/e-invitations/");
        assert(await page.locator("#content-dialog").isVisible());
        await page.locator(".dialog-close").click();
        await page
          .getByRole("link", { name: "Shopping bag", exact: true })
          .click();
        await page.waitForURL("**/cart/");
        await ready();
        assert.match(
          await page.locator("[data-cart-item]").innerText(),
          /Ananya/,
        );
        assert.equal(
          await page.locator("#cart-subtotal").innerText(),
          "₹249.00",
        );
        assert.equal(await page.locator("#cart-tax").innerText(), "₹44.82");
        assert.equal(await page.locator("#cart-total").innerText(), "₹293.82");
        assert(await page.locator("#cart-digital-delivery-row").isVisible());
        assert.match(
          await page.locator("#cart-digital-delivery-row").innerText(),
          /Included/,
        );
        assert.equal(
          await page.locator("#cart-shipping-row").isVisible(),
          false,
        );
        assert.equal(
          await page.locator("#cart-shipping-fields").isVisible(),
          false,
        );
        await page.locator(".cart-review").click();
        assert(await page.locator("#cart-details-dialog").isVisible());
        await page.locator("#cart-save-details").click();
        await page.waitForFunction(
          () =>
            document.querySelector(".app-notification-message")?.textContent ===
            "Please check the highlighted fields and try again.",
        );
        assert.equal(await page.locator(".app-notification").count(), 1);
        assert(
          await page
            .locator("#cart-details-dialog .app-notification")
            .isVisible(),
        );
        assert.equal(
          await page.locator("#cart-name").getAttribute("aria-invalid"),
          "true",
        );
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "cart-name",
        );
        await page.locator("#cart-name").fill("Ananya Kumar");
        await page.locator("#cart-email").fill("ananya@example.com");
        await page.locator("#cart-phone").fill("9876543210");
        await page.locator("#cart-save-details").click();
        await page.waitForFunction(
          () =>
            document.querySelector(".app-notification-message")?.textContent ===
            "Choose your state or union territory.",
        );
        assert.equal(await page.locator(".app-notification").count(), 1);
        assert.equal(
          await page
            .locator("#cart-state")
            .evaluate((el) => getComputedStyle(el).backgroundColor),
          "rgb(255, 246, 246)",
        );
        const toast = await page.locator(".app-notification").boundingBox();
        assert(
          toast && toast.y <= 24 && Math.abs(toast.x + toast.width - 1420) < 2,
        );
        assert(
          await page.locator(".app-notification-close").evaluate((el) => {
            const r = el.getBoundingClientRect();
            return el.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            );
          }),
        );
        await page.screenshot({
          path: `performance-results/checkout-error-${name}.png`,
          animations: "disabled",
        });
        for (const dismissal of ["mouse", "keyboard", "escape"]) {
          if (dismissal === "mouse")
            await page.locator(".app-notification-close").click();
          else if (dismissal === "keyboard") {
            await page.locator(".app-notification-close").focus();
            await page.keyboard.press("Enter");
          } else {
            await page.locator("#cart-state").focus();
            await page.keyboard.press("Escape");
          }
          assert.equal(await page.locator(".app-notification").count(), 0);
          assert(await page.locator("#cart-details-dialog").isVisible());
          assert.equal(
            await page.locator("#cart-name").inputValue(),
            "Ananya Kumar",
          );
          assert.equal(
            await page.locator("#cart-state").getAttribute("aria-invalid"),
            "true",
          );
          await page.locator("#cart-save-details").click();
          await page.locator(".app-notification").waitFor();
        }
        await page.locator("#cart-state").selectOption("Tamil Nadu");
        assert.equal(
          await page.locator("#cart-state").getAttribute("aria-invalid"),
          null,
        );
        assert.equal(await page.locator(".app-notification").count(), 0);
        await page.locator("#cart-save-details").click();
        assert.equal(
          await page.locator("#cart-save-details").getAttribute("aria-busy"),
          "true",
        );
        assert(await page.locator("#cart-save-details").isDisabled());
        assert(await page.locator(".cart-save-spinner").isVisible());
        assert(await page.locator("#cart-name").isDisabled());
        await page.keyboard.press("Escape");
        assert(await page.locator("#cart-details-dialog").isVisible());
        await page
          .locator("#cart-contact-form")
          .evaluate((form) => form.requestSubmit());
        await page.locator("#cart-details-dialog").waitFor({ state: "hidden" });
        assert.equal(
          await page.locator("#cart-save-details").getAttribute("aria-busy"),
          "false",
        );
        assert.match(
          await page.locator("#cart-contact-summary").innerText(),
          /Ananya Kumar/,
        );
        await page.locator("input[value=card]").check();
        await page.locator(".cart-review").click();
        assert(await page.locator("#cart-reviewed").isVisible());
        assert.match(
          await page.locator("#cart-reviewed-details").innerText(),
          /Card selected · ₹293.82/,
        );
        assert(await page.locator("#cart-reviewed button").isDisabled());
        assert.equal(
          await page.evaluate(() =>
            Object.keys(localStorage).some((k) =>
              localStorage.getItem(k).includes("ananya@example.com"),
            ),
          ),
          false,
        );
        await page.locator("#cart-coupon").fill("NOTAPPROVED");
        await page.locator(".cart-coupon-disclosure summary").click();
        assert.equal(await page.locator("#cart-coupon").isVisible(), false);
        await page.locator(".cart-coupon-disclosure summary").focus();
        await page.keyboard.press("Enter");
        assert(await page.locator("#cart-coupon").isVisible());
        assert.equal(
          await page.locator("#cart-coupon").inputValue(),
          "NOTAPPROVED",
        );
        await page.locator("#cart-coupon-form button").click();
        assert.match(
          await page.locator("#cart-coupon-status").innerText(),
          /isn’t available/,
        );
        assert.equal(await page.locator("#cart-total").innerText(), "₹293.82");
      },
    );
    await check(
      "details modal saves explicitly and cancel, close and Escape preserve the saved summary",
      async () => {
        const stored = await page.evaluate(() =>
          sessionStorage.getItem("vizha-checkout-contact-v1"),
        );
        for (const closeMethod of ["cancel", "close", "escape", "backdrop"]) {
          await page.locator("#cart-edit-details").click();
          await page.locator("#cart-name").fill("Unsaved change");
          assert.equal(
            await page.evaluate(() =>
              sessionStorage.getItem("vizha-checkout-contact-v1"),
            ),
            stored,
          );
          if (closeMethod === "escape") await page.keyboard.press("Escape");
          else if (closeMethod === "backdrop") await page.mouse.click(2, 2);
          else
            await page
              .locator(
                closeMethod === "close"
                  ? ".cart-details-close"
                  : ".cart-details-dialog-actions [data-close-details]",
              )
              .click();
          await page
            .locator("#cart-details-dialog")
            .waitFor({ state: "hidden" });
          await page.waitForFunction(
            () => document.activeElement.id === "cart-edit-details",
          );
          assert.match(
            await page.locator("#cart-contact-summary").innerText(),
            /Ananya Kumar/,
          );
          assert.doesNotMatch(
            await page.locator("#cart-contact-summary").innerText(),
            /Unsaved/,
          );
        }
        await page.locator("#cart-edit-details").click();
        await page.locator("#cart-name").fill("Discard on refresh");
        await page.reload();
        await ready();
        assert.equal(
          await page.locator("#cart-details-dialog").isVisible(),
          false,
        );
        assert.match(
          await page.locator("#cart-contact-summary").innerText(),
          /Ananya Kumar/,
        );
        await page.locator("#cart-edit-details").click();
        await page.locator("#cart-name").fill("Updated guest");
        await page.evaluate(() => {
          window.originalSessionWrite = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (this === sessionStorage && key === "vizha-checkout-contact-v1")
              throw Error("Storage blocked");
            return window.originalSessionWrite.call(this, key, value);
          };
        });
        await page.locator("#cart-save-details").click();
        await page.waitForFunction(() =>
          document
            .querySelector("#cart-details-error")
            .textContent.includes("couldn’t be saved"),
        );
        assert.match(
          await page.locator("#cart-details-error").innerText(),
          /couldn’t be saved/,
        );
        assert(await page.locator("#cart-details-dialog").isVisible());
        assert(await page.locator("#cart-save-details").isEnabled());
        assert.equal(
          await page.locator(".cart-save-spinner").isVisible(),
          false,
        );
        assert.match(
          await page.locator("#cart-contact-summary").innerText(),
          /Ananya Kumar/,
        );
        await page.evaluate(() => {
          Storage.prototype.setItem = window.originalSessionWrite;
        });
        await page.locator("#cart-save-details").click();
        await page.locator("#cart-details-dialog").waitFor({ state: "hidden" });
        assert.match(
          await page.locator("#cart-contact-summary").innerText(),
          /Updated guest/,
        );
        await page.locator("#cart-edit-details").click();
        await page.locator("#cart-name").fill("Ananya Kumar");
        await page.locator("#cart-save-details").click();
        await page.locator("#cart-details-dialog").waitFor({ state: "hidden" });
      },
    );
    await check(
      "optional invoice, region changes, consent and wallet preference survive reload",
      async () => {
        await page.locator("#cart-edit-details").click();
        assert.equal(
          await page.locator("#cart-whatsappUpdates").isChecked(),
          false,
        );
        await page.locator("#cart-invoiceRequested").check();
        assert(await page.locator("#cart-invoice-fields").isVisible());
        await page.locator("#cart-save-details").click();
        assert.equal(
          await page.locator("#cart-company").getAttribute("aria-invalid"),
          "true",
        );
        await page.locator("#cart-company").fill("Example Studio");
        await page.locator("#cart-gstin").fill("33ABCDE1234F1Z5");
        await page
          .locator("#cart-billingAddress")
          .fill("12 Sample Road, Chennai");
        await page.locator("#cart-whatsappUpdates").check();
        await page.locator("#cart-save-details").click();
        await page.locator("#cart-details-dialog").waitFor({ state: "hidden" });
        await page.locator("input[value=wallet]").check();
        await page.locator(".cart-review").click();
        assert.match(
          await page.locator("#cart-contact-summary").innerText(),
          /GST invoice[\s\S]*Example Studio[\s\S]*33ABCDE1234F1Z5[\s\S]*12 Sample Road, Chennai/,
        );
        assert.match(
          await page.locator("#cart-reviewed-details").innerText(),
          /Wallet selected/,
        );
        assert.doesNotMatch(
          await page.locator("#cart-reviewed-details").innerText(),
          /ananya@example.com|12 Sample Road/,
        );
        await page.reload();
        await ready();
        assert.match(
          await page.locator("#cart-contact-summary").innerText(),
          /Example Studio/,
        );
        assert(await page.locator("input[value=wallet]").isChecked());
        await page.locator("#cart-edit-details").click();
        assert(await page.locator("#cart-invoiceRequested").isChecked());
        assert(await page.locator("#cart-invoice-fields").isVisible());
        assert.equal(
          await page.locator("#cart-company").inputValue(),
          "Example Studio",
        );
        assert.equal(
          await page.locator("#cart-state").inputValue(),
          "Tamil Nadu",
        );
        assert(await page.locator("#cart-whatsappUpdates").isChecked());
        await page.locator("#cart-country").selectOption("GB");
        assert.equal(await page.locator("#cart-state").isVisible(), false);
        assert(await page.locator("#cart-state").isDisabled());
        await page.locator("#cart-region").fill("London");
        await page.locator("#cart-invoiceRequested").uncheck();
        assert(await page.locator("#cart-gstin").isDisabled());
        await page.locator("#cart-save-details").click();
        await page.locator("#cart-details-dialog").waitFor({ state: "hidden" });
        await page.locator(".cart-review").click();
        assert.match(
          await page.locator("#cart-reviewed-details").innerText(),
          /London, United Kingdom/,
        );
        assert.doesNotMatch(
          await page.locator("#cart-reviewed-details").innerText(),
          /Example Studio/,
        );
        await page.locator("#cart-edit-details").click();
        await page.locator("#cart-country").selectOption("IN");
        assert.equal(
          await page.locator("#cart-state").inputValue(),
          "Tamil Nadu",
        );
        await page.locator("#cart-whatsappUpdates").uncheck();
        await page.locator("#cart-save-details").click();
        await page.locator("#cart-details-dialog").waitFor({ state: "hidden" });
        await page.locator("input[value=card]").check();
        assert.equal(await page.locator("#cart-reviewed").isVisible(), false);
      },
    );
    await check(
      "edit again updates the same item and retains contact on reload",
      async () => {
        await page.locator("[data-cart-edit]").click();
        assert.equal(new URL(page.url()).pathname, "/cart/");
        assert.equal(
          await page.locator("#quick-person-0").inputValue(),
          "Ananya",
        );
        await page.locator("#quick-person-0").fill("Anika");
        await page.locator("[data-quick-add]").click();
        await page.locator('[data-cart-state="saved"]').waitFor();
        assert(await page.locator("#content-dialog").isVisible());
        assert.equal(new URL(page.url()).pathname, "/cart/");
        await page.locator(".dialog-close").click();
        await page.locator("#content-dialog").waitFor({ state: "hidden" });
        await page.waitForFunction(() =>
          document.activeElement.hasAttribute("data-cart-edit"),
        );
        assert.equal(await page.locator("[data-cart-item]").count(), 1);
        assert.match(
          await page.locator("[data-cart-item]").innerText(),
          /Anika/,
        );
        assert.equal(await page.locator("#cart-reviewed").isVisible(), false);
        await page.reload();
        await ready();
        assert.equal(
          await page.locator("#cart-name").inputValue(),
          "Ananya Kumar",
        );
        assert.equal(
          await page.locator("#cart-email").inputValue(),
          "ananya@example.com",
        );
        assert(await page.locator("input[value=card]").isChecked());
      },
    );
    await check(
      "desktop, tablet and phone layouts plus accessibility",
      async () => {
        for (const width of [1920, 1440, 1024, 768, 390, 320]) {
          await page.setViewportSize({ width, height: 1000 });
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
          });
          await page.screenshot({
            path: `performance-results/cart-${name}-${width}.png`,
            fullPage: true,
            animations: "disabled",
          });
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth),
            width,
          );
          const button = await page.locator(".cart-review").boundingBox();
          assert(button && button.x >= 0 && button.x + button.width <= width);
          if (width > 1100) {
            const canvas = await page.locator(".cart-page").boundingBox();
            assert(Math.abs(canvas.width - width * 0.8) < 1);
          }
          await page.addScriptTag({
            path: require.resolve("axe-core/axe.min.js"),
          });
          const violations = await page.evaluate(async () =>
            (
              await window.axe.run(document.querySelector("#main"), {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21aa"],
                },
              })
            ).violations.map((v) => ({
              id: v.id,
              nodes: v.nodes.map((n) => n.target),
            })),
          );
          assert.deepEqual(violations, []);
          if ([1440, 390, 320].includes(width)) {
            await page.locator("#cart-edit-details").click();
            await page.locator("#cart-invoiceRequested").check();
            const bounds = await page
              .locator("#cart-details-dialog")
              .boundingBox();
            assert(
              bounds &&
                bounds.x >= 0 &&
                bounds.x + bounds.width <= width &&
                bounds.height <= 1000,
            );
            const save = await page.locator("#cart-save-details").boundingBox();
            assert(save && save.y >= 0 && save.y + save.height <= 1000);
            await page.locator("#cart-save-details").focus();
            await page.keyboard.press("Tab");
            // Native dialogs may let Tab visit browser chrome before wrapping.
            // No background page control may receive focus during that cycle.
            if (
              await page.evaluate(
                () => document.activeElement === document.body,
              )
            )
              await page.keyboard.press("Tab");
            assert(
              await page.evaluate(() =>
                Boolean(document.activeElement.closest("#cart-details-dialog")),
              ),
            );
            const modalViolations = await page.evaluate(async () => {
              const dialog = document.querySelector("#cart-details-dialog");
              await Promise.allSettled(
                dialog
                  .getAnimations({ subtree: true })
                  .map((animation) => animation.finished),
              );
              return (
                await window.axe.run(dialog, {
                  runOnly: {
                    type: "tag",
                    values: ["wcag2a", "wcag2aa", "wcag21aa"],
                  },
                })
              ).violations.map((v) => ({
                id: v.id,
                nodes: v.nodes.map((node) => ({
                  target: node.target,
                  summary: node.failureSummary,
                })),
              }));
            });
            assert.deepEqual(modalViolations, []);
            await page.locator("#cart-details-dialog").screenshot({
              path: `performance-results/details-${name}-${width}.png`,
              animations: "disabled",
            });
            await page.keyboard.press("Escape");
            await page
              .locator("#cart-details-dialog")
              .waitFor({ state: "hidden" });
          }
        }
        await page.locator(".menu-toggle").click();
        await page
          .locator("#menu-dialog")
          .getByRole("link", { name: "Your cart" })
          .click();
        await page.locator("#menu-dialog").waitFor({ state: "hidden" });
        assert.equal(new URL(page.url()).pathname, "/cart/");
      },
    );
    await check(
      "cross-tab removal updates totals and clears review; storage failure retries",
      async () => {
        await page.locator(".cart-review").click();
        await page.locator("#cart-edit-details").click();
        const other = await context.newPage();
        await other.goto(`${base}/cart/`);
        await other.locator("[data-ready=true]").waitFor();
        await other.locator("[data-cart-remove]").click();
        await page.locator(".cart-empty").waitFor();
        assert.equal(await page.locator("#cart-layout").isVisible(), false);
        assert.equal(
          await page.locator("#cart-details-dialog").isVisible(),
          false,
        );
        assert.equal(
          await page.evaluate(() =>
            document.body.classList.contains("cart-details-open"),
          ),
          false,
        );
        await other.close();
        await page.evaluate(() => {
          window.originalGet = Storage.prototype.getItem;
          window.originalKey = Storage.prototype.key;
          Storage.prototype.getItem = () => {
            throw Error("Storage blocked");
          };
          Storage.prototype.key = () => {
            throw Error("Storage blocked");
          };
          // Add a storage key so enumeration must access storage.key().
          localStorage.setItem("cart-test", "1");
          window.dispatchEvent(new Event("storage"));
        });
        await page.locator("[data-cart-retry]").waitFor();
        await page.evaluate(() => {
          Storage.prototype.getItem = window.originalGet;
          Storage.prototype.key = window.originalKey;
          localStorage.removeItem("cart-test");
        });
        await page.locator("[data-cart-retry]").click();
        assert(await page.locator(".cart-empty a").isVisible());
        assert.deepEqual(errors, []);
      },
    );
  } finally {
    await browser.close();
  }
}
await writeFile(
  "performance-results/cart.json",
  JSON.stringify(results, null, 2),
);
if (results.some((r) => r.status === "FAIL")) process.exitCode = 1;
