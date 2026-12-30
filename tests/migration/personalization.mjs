import { finishEditorSteps } from "../helpers/editor-steps.mjs";
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { installAxe } from "../helpers/accessibility.mjs";
import { authenticateTestContext } from "../helpers/test-auth.ts";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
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
  await authenticateTestContext(context, base);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("download", () => errors.push("Unexpected customer download"));
  const ready = () => page.locator('[data-ready="true"]').waitFor();
  const open = async (language = "ta") => {
    if (name === "webkit") await page.waitForLoadState("networkidle");
    await page.goto(`${base}/e-invitations/?design=1&language=${language}`);
    await ready();
    const originalImage = await page
      .locator(".invitation-preview-frame .studio-card img")
      .first()
      .elementHandle();
    const originalFrame = await page
      .locator(".invitation-preview-frame")
      .boundingBox();
    const originalModal = await page.locator("#content-dialog").boundingBox();
    await page.locator("[data-personalize]").first().click();
    assert.equal(new URL(page.url()).pathname, "/e-invitations/");
    await page.locator("#quick-template-p1-layer-14").waitFor();
    assert.equal(
      await page
        .locator("#editor-art .studio-card img")
        .first()
        .getAttribute("src"),
      await originalImage.getAttribute("src"),
    );
    assert.deepEqual(
      await page.locator(".invitation-preview-frame").boundingBox(),
      originalFrame,
    );
    assert.deepEqual(
      await page.locator("#content-dialog").boundingBox(),
      originalModal,
    );
    assert.equal(
      await page
        .locator("#personalize-form")
        .evaluate((form) => getComputedStyle(form).scrollbarWidth),
      "none",
    );
    await originalImage.dispose();
  };
  const cartItems = () => page.locator("[data-cart-item]");
  const addAndVisitCart = async () => {
    const currentUrl = page.url();
    await finishEditorSteps(page);
    await page.locator("[data-quick-add]").click();
    await page.locator('[data-quick-add][data-cart-state="saved"]').waitFor();
    assert.equal(page.url(), currentUrl);
    assert(await page.locator("#content-dialog").isVisible());
    await page.locator(".dialog-close").click();
    await page.locator("#content-dialog").waitFor({ state: "hidden" });
    if (new URL(page.url()).pathname !== "/cart/") {
      await page
        .getByRole("link", { name: "Shopping bag", exact: true })
        .click();
      await page.waitForURL("**/cart/");
      await ready();
    }
  };
  async function check(title, run) {
    try {
      await run();
      results.push({ browser: name, title, status: "PASS" });
    } catch (error) {
      results.push({
        browser: name,
        title,
        status: "FAIL",
        error: error.stack,
      });
    }
    await writeFile(
      "performance-results/personalization.json",
      JSON.stringify(results, null, 2),
    );
    console.log(results.at(-1).status, name, title, results.at(-1).error || "");
    if (results.at(-1).status === "FAIL") throw new Error(`${name}: ${title}`);
  }
  try {
    await check(
      "basic wording draft restores after reopening the invitation",
      async () => {
        await open();
        const designId = await page
          .locator("#content-dialog")
          .getAttribute("data-product-id");
        await page.evaluate((id) => {
          localStorage.removeItem(`vizha-invitation-draft-v1:${id}:ta`);
        }, designId);
        const name = page.locator("#quick-template-p1-layer-14");
        await name.fill("Persisted test name");
        await page.locator(".dialog-close").click();
        await open();
        assert.equal(await name.inputValue(), "Persisted test name");
        await page.locator(".dialog-close").click();
      },
    );
    await check(
      "calendar selection, leap days and Escape preserve the editor",
      async () => {
        await open();
        const input = page.locator("#quick-date-p2-layer-27");
        const trigger = input.locator("..").getByRole("button");
        const calendar = page.locator("dialog.invitation-calendar");
        await input.fill("2028-02-28");
        await trigger.click();
        await calendar.waitFor();
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("Enter");
        assert.equal(await input.inputValue(), "2028-02-29");
        assert(await trigger.evaluate((el) => el === document.activeElement));
        await trigger.click();
        await calendar.getByRole("button", { name: "Next month" }).click();
        await page.keyboard.press("Escape");
        await calendar.waitFor({ state: "hidden" });
        assert(await page.locator("#content-dialog[open]").isVisible());
        assert.equal(await input.inputValue(), "2028-02-29");
        await page.locator(".dialog-close").click();
      },
    );
    await check(
      "instant wording, basic cart editing, reload and independent copies",
      async () => {
        await open();
        assert.equal(
          await page
            .locator(".dialog-close")
            .evaluate((button) => getComputedStyle(button).outlineStyle),
          "none",
        );
        await page.locator("#quick-template-p1-layer-14").click();
        await page.keyboard.press("x");
        assert.equal(
          await page
            .locator("#quick-template-p1-layer-14")
            .evaluate((input) => getComputedStyle(input).outlineStyle),
          "none",
        );
        await page.keyboard.press("Tab");
        assert.equal(
          await page.evaluate(
            () => getComputedStyle(document.activeElement).outlineStyle,
          ),
          "solid",
        );
        await page.locator("#quick-template-p1-layer-14").evaluate((input) => {
          input.value = "அனன்யா";
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });
        await page
          .locator('#editor-art [data-layer="p1-layer-14"]')
          .filter({ hasText: "அனன்யா" })
          .waitFor();
        await page.locator("[data-quick-back]").click();
        assert.match(
          await page.locator("#preview-invitation").innerText(),
          /அனன்யா/,
        );
        await page.locator("[data-personalize]").first().click();
        assert.equal(
          await page.locator("#quick-template-p1-layer-14").inputValue(),
          "அனன்யா",
        );
        await page.locator("#quick-template-p1-layer-17").fill("சுப நாள்");
        assert.match(await page.locator("#editor-art").innerText(), /சுப நாள்/);
        await page
          .locator("#quick-template-p1-layer-22")
          .fill("<b>With all our love</b>");
        assert.equal(
          await page
            .locator('#editor-art [data-layer="p1-layer-22"] b')
            .count(),
          0,
        );
        await page.screenshot({
          path: `performance-results/quick-${name}-desktop.png`,
        });
        await addAndVisitCart();
        assert.equal(await cartItems().count(), 1);
        await page.locator("[data-cart-edit]").click();
        await page.locator("[data-quick-back]").click();
        assert.equal(
          await page.locator('[data-preview-language="en"]').count(),
          0,
        );
        await page.locator("[data-personalize]").first().click();
        await finishEditorSteps(page);
        assert.match(
          await page.locator("[data-quick-add]").innerText(),
          /Update cart/,
        );
        await page.locator('[data-step-index="0"]').click();
        await page.locator("[data-quick-back]").click();
        assert.match(
          await page.locator("#preview-invitation").innerText(),
          /அனன்யா/,
        );
        await page.locator("[data-personalize]").first().click();
        assert.equal(
          await page.locator("#quick-template-p1-layer-14").inputValue(),
          "அனன்யா",
        );
        await page.locator("#quick-template-p1-layer-14").fill("அனிகா");
        await addAndVisitCart();
        assert.equal(await cartItems().count(), 1);
        await page.goto(`${base}/e-invitations/?cart=1`);
        await page.waitForURL("**/cart/");
        await ready();
        assert.equal(await cartItems().count(), 1);
        assert.match(await cartItems().innerText(), /அனிகா/);
        await open();
        await page
          .locator("#quick-template-p1-layer-14")
          .fill("Second invitation");
        await addAndVisitCart();
        assert.equal(await cartItems().count(), 2);
        assert.match(await cartItems().last().innerText(), /அனிகா/);
      },
    );
    await check(
      "advanced handoff, real studio edit, same-item save and correct editor return",
      async () => {
        await cartItems().last().locator("[data-cart-edit]").click();
        await page.locator("[data-advanced]").click();
        await page.waitForURL("**/studio/**");
        await ready();
        assert.equal(await page.locator("#add-to-cart-button").count(), 1);
        assert.equal(await page.locator('[data-tab="details"]').count(), 1);
        assert.match(await page.locator("#canvas-wrap").innerText(), /அனிகா/);
        assert.match(await page.locator("#canvas-wrap").innerText(), /சுப நாள்/);
        await page.locator('[data-tab="layers"]').click();
        await page.locator('button[data-select="p1-layer-14"]').click();
        await page
          .locator('textarea[data-prop="text"]')
          .fill("Studio saved name");
        await page.locator('input[data-prop="size"]').fill("51");
        await page.locator('input[data-prop="size"]').press("Tab");
        await page.keyboard.press("Control+s");
        assert.equal(
          await page
            .locator("#studio-language option:enabled")
            .allTextContents()
            .then((values) => values.length),
          1,
        );
        assert.equal(await page.locator("#studio-language").inputValue(), "ta");
        assert.match(
          await page.locator("#canvas-wrap").innerText(),
          /Studio saved name/,
        );
        await page.setViewportSize({ width: 320, height: 844 });
        const cartButton = await page
          .locator("#add-to-cart-button")
          .boundingBox();
        assert(
          cartButton &&
            cartButton.x >= 0 &&
            cartButton.x + cartButton.width <= 320,
        );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth),
          320,
        );
        await page.screenshot({
          path: `performance-results/studio-${name}-320.png`,
        });
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.locator("#add-to-cart-button").click();
        await page.waitForURL("**/cart/");
        await ready();
        assert.equal(await cartItems().count(), 2);
        assert.match(
          await cartItems().first().innerText(),
          /Studio personalization/,
        );
        await page.screenshot({
          path: `performance-results/cart-${name}-desktop.png`,
        });
        await cartItems().first().locator("[data-cart-edit]").click();
        await page.waitForURL("**/studio/**");
        await ready();
        assert.match(
          await page.locator("#canvas-wrap").innerText(),
          /Studio saved name/,
        );
        await page.locator('[data-tab="layers"]').click();
        await page.locator('button[data-select="p1-layer-14"]').click();
        assert.equal(
          await page.locator('input[data-prop="size"]').inputValue(),
          "51",
        );
        assert.equal(
          await page.getByRole("button", { name: /download/i }).count(),
          0,
        );
        await page.reload();
        await ready();
        assert.match(
          await page.locator("#canvas-wrap").innerText(),
          /Studio saved name/,
        );
        await page.locator("#add-to-cart-button").click();
        await page.waitForURL("**/cart/");
        await ready();
        assert.equal(await cartItems().count(), 2);
        await cartItems().last().locator("[data-cart-edit]").click();
        assert.equal(
          await page.locator("#quick-template-p1-layer-14").inputValue(),
          "Second invitation",
        );
      },
    );
    await check(
      "unsupported languages fall back to the available Tamil template",
      async () => {
        for (const language of ["ta", "te", "kn", "ml", "hi", "en"]) {
          await open(language);
          assert.equal(
            await page
              .locator("#content-dialog")
              .getAttribute("data-invitation-language"),
            "ta",
          );
          await page.locator("[data-quick-back]").click();
          for (const unavailable of ["ta", "te", "kn", "ml", "hi", "en"])
            assert.equal(
              await page
                .locator(`[data-preview-language="${unavailable}"]`)
                .count(),
              0,
            );
          await page.locator(".dialog-close").click();
        }
      },
    );
    await check(
      "mobile preview, sticky actions, keyboard focus, reduced motion and accessibility",
      async () => {
        for (const width of [320, 390, 768]) {
          await page.setViewportSize({ width, height: 844 });
          await open("en");
          const bounds = await page.locator("#content-dialog").boundingBox();
          assert(bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
          assert(await page.locator("[data-quick-next]").isVisible());
          assert(await page.locator("[data-quick-add]").isHidden());
          assert(await page.locator("#editor-art").isVisible());
          await page
            .locator("#quick-template-p1-layer-14")
            .fill("Mobile preview");
          assert.equal(
            await page
              .locator('#editor-art [data-layer="p1-layer-14"]')
              .innerText(),
            "Mobile preview",
          );
          const frame = await page
            .locator(".invitation-preview-frame")
            .boundingBox();
          const needsScroll = await page
            .locator("#personalize-form")
            .evaluate((form) => form.scrollHeight > form.clientHeight + 1);
          await page.locator("#personalize-form").hover();
          await page.mouse.wheel(0, 1600);
          if (needsScroll)
            await page.waitForFunction(
              () => document.querySelector("#personalize-form").scrollTop > 0,
            );
          await page
            .locator("#quick-template-p1-layer-22")
            .fill("All fields remain reachable");
          assert.equal(
            await page
              .locator("#personalize-form")
              .evaluate((form) => form.scrollTop > 0),
            needsScroll,
          );
          assert.deepEqual(
            await page.locator(".invitation-preview-frame").boundingBox(),
            frame,
          );
          await page.locator("#quick-template-p1-layer-14").focus();
          await page.screenshot({
            path: `performance-results/quick-${name}-${width}.png`,
          });
        }
        await installAxe(page);
        const violations = await page.evaluate(async () =>
          (
            await window.axe.run(document.querySelector("#content-dialog"), {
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
        await page.keyboard.press("Escape");
        assert.equal(
          await page.locator("#content-dialog").getAttribute("open"),
          null,
        );
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open();
        assert.equal(
          await page
            .locator("#dialog-content")
            .evaluate((el) => el.getAnimations().length),
          0,
        );
        for (let i = 0; i < 16; i++) {
          await page.keyboard.press("Tab");
          assert(
            await page.evaluate(
              () =>
                document
                  .querySelector("#content-dialog")
                  .contains(document.activeElement) ||
                document.activeElement === document.body,
            ),
          );
        }
      },
    );
    await check(
      "server failure keeps the editor and wording; retry commits successfully",
      async () => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await open("en");
        await page.route("**/api/cart/items/**", (route) =>
          route.fulfill({
            status: 503,
            json: { error: "Your changes could not be saved." },
          }),
        );
        await page
          .locator("#quick-template-p1-layer-14")
          .fill("Keep this wording");
        await finishEditorSteps(page);
        await page.locator("[data-quick-add]").click();
        await page
          .locator("#personalization-status")
          .filter({ hasText: "could not be saved" })
          .waitFor();
        await page.locator('[data-step-index="0"]').click();
        await page
          .locator('#editor-art [data-layer="p1-layer-14"]')
          .filter({ hasText: "Keep this wording" })
          .waitFor();
        assert.equal(
          await page
            .locator('#editor-art [data-layer="p1-layer-14"]')
            .innerText(),
          "Keep this wording",
        );
        assert.equal(
          await page.locator('[data-cart-state="saved"]').count(),
          0,
        );
        await page.unroute("**/api/cart/items/**");
        await addAndVisitCart();
        assert.equal(await cartItems().count(), 3);
        await cartItems().first().locator("[data-cart-remove]").click();
        await page.waitForFunction(
          () => document.querySelectorAll("[data-cart-item]").length === 2,
        );
        assert.equal(await cartItems().count(), 2);
        assert.deepEqual(errors, []);
      },
    );
    await check(
      "cart page waits for route styles after studio navigation",
      async () => {
        await page.goto(`${base}/studio/?design=1&language=ta`);
        await ready();
        let releaseStyle;
        const delayed = new Promise((resolve) => {
          releaseStyle = resolve;
        });
        let styleRequested;
        const requested = new Promise((resolve) => {
          styleRequested = resolve;
        });
        await page.route(
          "**/assets/style-bundles/cart-*.css",
          async (route) => {
            const response = await route.fetch();
            styleRequested();
            await delayed;
            await route.fulfill({ response });
          },
        );
        try {
          await page.locator("#add-to-cart-button").click();
          await requested;
          assert(await page.locator("#add-to-cart-button").isVisible());
          assert.equal(await page.locator("#content-dialog[open]").count(), 0);
          releaseStyle();
          await page.waitForURL("**/cart/");
          await ready();
          assert.equal(await page.locator("#content-dialog[open]").count(), 0);
          assert.equal(
            await page
              .locator("#cart-pay")
              .evaluate((button) => getComputedStyle(button).backgroundColor),
            "rgb(120, 18, 49)",
          );
        } finally {
          releaseStyle();
          await page.unroute("**/assets/style-bundles/cart-*.css");
        }
      },
    );
    await check(
      "dismissed invitation links stay closed on refresh and history return",
      async () => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        for (const closeWith of ["button", "escape", "backdrop"]) {
          await page.goto(
            `${base}/e-invitations/?design=1&language=ta&occasion=wedding&source=kept#collection`,
          );
          await ready();
          await page.locator("#content-dialog[open]").waitFor();
          const before = await page.evaluate(() => {
            history.replaceState(
              { ...history.state, closeAudit: "preserved" },
              "",
              location.href,
            );
            return {
              length: history.length,
              catalogue: history.state.vizhaCatalogue,
            };
          });
          if (closeWith === "button")
            await page.locator(".dialog-close").click();
          else if (closeWith === "escape") await page.keyboard.press("Escape");
          else {
            const box = await page.locator("#content-dialog").boundingBox();
            await page.mouse.click(box.x - 8, box.y + 40);
          }
          await page.waitForURL((url) => !url.searchParams.has("design"));
          assert.equal(new URL(page.url()).searchParams.get("language"), "ta");
          assert.equal(
            new URL(page.url()).searchParams.get("occasion"),
            "wedding",
          );
          assert.equal(new URL(page.url()).searchParams.get("source"), "kept");
          assert.equal(new URL(page.url()).hash, "#collection");
          assert.deepEqual(
            await page.evaluate(() => ({
              length: history.length,
              catalogue: history.state.vizhaCatalogue,
            })),
            before,
          );
          assert.equal(
            await page.evaluate(() => history.state.closeAudit),
            "preserved",
          );
          await page.reload();
          await ready();
          assert.equal(await page.locator("#content-dialog[open]").count(), 0);
          assert.equal(
            await page
              .locator('[data-filter="wedding"]')
              .getAttribute("aria-selected"),
            "true",
          );
        }
        await page.goto(`${base}/e-invitations/?design=1&language=ta`);
        await ready();
        await page.reload();
        await ready();
        assert.match(
          await page.locator("#dialog-title").innerText(),
          /Silk & Temple/,
        );
        await page.locator(".dialog-close").click();
        await page.waitForURL((url) => !url.searchParams.has("design"));
        await page
          .getByRole("link", { name: "Shopping bag", exact: true })
          .click();
        await page.waitForURL("**/cart/");
        await ready();
        await page.goBack();
        await ready();
        assert.equal(await page.locator("#content-dialog[open]").count(), 0);
        assert.equal(new URL(page.url()).searchParams.has("design"), false);
      },
    );
    await check(
      "closing a saved-item deep link clears restore parameters and preserves the server snapshot",
      async () => {
        await open("ta");
        await page
          .locator("#quick-template-p1-layer-14")
          .fill("Saved after dismissal");
        await finishEditorSteps(page);
        await page.locator("[data-quick-add]").click();
        await page.locator('[data-cart-state="saved"]').waitFor();
        const id = await page
          .locator("#content-dialog")
          .getAttribute("data-invitation-edit-id");
        assert(id);
        await page.goto(
          `${base}/e-invitations/?design=1&language=ta&edit=${id}`,
        );
        await ready();
        assert.equal(
          await page.locator("#quick-template-p1-layer-14").inputValue(),
          "Saved after dismissal",
        );
        await page.locator(".dialog-close").click();
        await page.waitForURL(
          (url) =>
            !url.searchParams.has("edit") && !url.searchParams.has("design"),
        );
        await page.reload();
        await ready();
        assert.equal(await page.locator("#content-dialog[open]").count(), 0);
        const cart = await (
          await context.request.get(`${base}/api/cart/`)
        ).json();
        assert.equal(
          cart.items.find((item) => item.id === id).basic.templateValues[
            "p1-layer-14"
          ],
          "Saved after dismissal",
        );
        assert.equal(
          await page.evaluate(() =>
            Object.keys(localStorage).some(
              (key) =>
                key.startsWith("vizha-personalization-v1:") ||
                key.startsWith("vizha-cart-v1:"),
            ),
          ),
          false,
        );
      },
    );
    await check(
      "add confirms in place, ignores repeat submits, then updates the same item after editing",
      async () => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await open("en");
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const initialUrl = page.url();
        const snapshot = async () => {
          const response = await context.request.get(`${base}/api/cart/`);
          assert.equal(response.status(), 200);
          return Object.fromEntries(
            (await response.json()).items.map((item) => [
              item.id,
              JSON.stringify(item),
            ]),
          );
        };
        const before = await snapshot();
        await page
          .locator("#quick-template-p1-layer-14")
          .fill("Confirmed in place");
        await finishEditorSteps(page);
        await page.locator("[data-quick-add]").click();
        const button = page.locator("[data-quick-add]");
        await page.locator('[data-cart-state="saved"]').waitFor();
        assert.equal(page.url(), initialUrl);
        assert(await page.locator("#content-dialog").isVisible());
        assert.equal(await button.innerText(), "Added to cart");
        assert.equal(
          await page
            .locator(".quick-cart-check")
            .evaluate((el) => getComputedStyle(el).animationName),
          "quick-cart-tick",
        );
        assert.equal(await button.getAttribute("aria-disabled"), "true");
        assert.equal(
          await page.evaluate(() =>
            document.activeElement.hasAttribute("data-quick-add"),
          ),
          true,
        );
        const addedToast = page.locator(
          '.app-notification[data-tone="success"]',
          { hasText: "Added to your cart." },
        );
        await addedToast.waitFor();
        assert.equal(
          await addedToast.locator(".app-notification-action").innerText(),
          "View cart",
        );
        const added = await snapshot();
        const newKey = Object.keys(added).find(
          (key) => !Object.hasOwn(before, key),
        );
        assert(newKey);
        assert.equal(Object.keys(added).length, Object.keys(before).length + 1);
        await page.locator("#personalize-form").evaluate((form) => {
          form.requestSubmit();
          form.requestSubmit();
        });
        assert.deepEqual(await snapshot(), added);
        await page.waitForFunction(
          () =>
            getComputedStyle(document.querySelector(".quick-cart-confirmation"))
              .opacity === "1",
        );
        for (const width of [1440, 768, 390, 320]) {
          await page.setViewportSize({ width, height: 844 });
          const size = await button.evaluate((el) => ({
            width: el.clientWidth,
            content: el.scrollWidth,
          }));
          assert(size.content <= size.width + 1);
          await page.screenshot({
            path: `performance-results/cart-confirm-${name}-${width}.png`,
          });
        }
        await page.locator('[data-step-index="0"]').click();
        await page
          .locator("#quick-template-p1-layer-14")
          .fill("Updated in place");
        await finishEditorSteps(page);
        assert.equal(await button.getAttribute("aria-disabled"), null);
        assert.match(await button.innerText(), /Update cart/);
        assert.equal(
          JSON.parse((await snapshot())[newKey]).basic.templateValues[
            "p1-layer-14"
          ],
          "Confirmed in place",
        );
        await page.emulateMedia({ reducedMotion: "reduce" });
        await button.click();
        await page.locator('[data-cart-state="saved"]').waitFor();
        assert.equal(await button.innerText(), "Cart updated");
        assert.equal(
          await page
            .locator(".quick-cart-check")
            .evaluate((el) => getComputedStyle(el).animationName),
          "none",
        );
        const updated = await snapshot();
        assert.equal(Object.keys(updated).length, Object.keys(added).length);
        assert.equal(
          JSON.parse(updated[newKey]).basic.templateValues["p1-layer-14"],
          "Updated in place",
        );
        assert.equal(page.url(), initialUrl);
        await page.locator('[data-step-index="0"]').click();
        await page.locator("[data-quick-back]").click();
        assert.match(
          await page.locator("#preview-invitation").innerText(),
          /Updated in place/,
        );
        await page.emulateMedia({ reducedMotion: "no-preference" });
      },
    );
  } finally {
    await browser.close();
  }
}
await writeFile(
  "performance-results/personalization.json",
  JSON.stringify(results, null, 2),
);
if (results.some((result) => result.status === "FAIL")) process.exitCode = 1;
