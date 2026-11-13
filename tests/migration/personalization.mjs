import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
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
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("download", () => errors.push("Unexpected customer download"));
  const ready = () => page.locator('[data-ready="true"]').waitFor();
  const open = async (language = "ta") => {
    // Let WebKit finish speculative Next prefetches before this fixture performs
    // a full navigation; otherwise its aborted fetches appear as page errors.
    if (name === "webkit") await page.waitForLoadState("networkidle");
    await page.goto(`${base}/e-invitations/?design=1216&language=${language}`);
    await ready();
    const originalImage = await page
      .locator(".invitation-preview-frame .invitation-background")
      .elementHandle();
    const originalFrame = await page
      .locator(".invitation-preview-frame")
      .boundingBox();
    const originalModal = await page.locator("#content-dialog").boundingBox();
    await page.locator("[data-personalize]").first().click();
    assert.equal(new URL(page.url()).pathname, "/e-invitations/");
    await page.locator("#quick-person-0").waitFor();
    assert(
      await originalImage.evaluate(
        (image) =>
          image ===
          document.querySelector("#editor-art .invitation-background"),
      ),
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
    console.log(
      results.at(-1).status,
      name,
      title,
      results.at(-1).error?.split("\n")[0] || "",
    );
  }
  try {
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
        await page.locator("#quick-person-0").click();
        await page.keyboard.press("x");
        assert.equal(
          await page
            .locator("#quick-person-0")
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
        const synchronous = await page
          .locator("#quick-person-0")
          .evaluate((input) => {
            input.value = "அனன்யா";
            input.dispatchEvent(new Event("input", { bubbles: true }));
            return document.querySelector("#editor-art .invitation-names")
              .textContent;
          });
        assert.equal(synchronous, "அனன்யா");
        await page.locator("[data-quick-back]").click();
        assert.match(
          await page.locator("#preview-invitation").innerText(),
          /அனன்யா/,
        );
        await page.locator("[data-personalize]").first().click();
        assert.equal(
          await page.locator("#quick-person-0").inputValue(),
          "அனன்யா",
        );
        await page.locator(".quick-labels summary").click();
        await page.locator("#quick-label-date").fill("சுப நாள்");
        assert.match(await page.locator("#editor-art").innerText(), /சுப நாள்/);
        await page.locator("#quick-closing").fill("<b>With all our love</b>");
        assert.equal(
          await page.locator("#editor-art .invitation-closing b").count(),
          0,
        );
        await page.screenshot({
          path: `performance-results/quick-${name}-desktop.png`,
        });
        await addAndVisitCart();
        assert.equal(await cartItems().count(), 1);
        await page.locator("[data-cart-edit]").click();
        await page.locator("[data-quick-back]").click();
        await page.locator('[data-preview-language="en"]').click();
        await page.locator("[data-personalize]").first().click();
        assert.match(
          await page.locator("[data-quick-add]").innerText(),
          /Update cart/,
        );
        await page.locator("[data-quick-back]").click();
        await page.locator('[data-preview-language="ta"]').click();
        assert.match(
          await page.locator("#preview-invitation").innerText(),
          /அனன்யா/,
        );
        await page.locator("[data-personalize]").first().click();
        assert.equal(
          await page.locator("#quick-person-0").inputValue(),
          "அனன்யா",
        );
        await page.locator("#quick-person-0").fill("அனிகா");
        await addAndVisitCart();
        assert.equal(await cartItems().count(), 1);
        await page.goto(`${base}/e-invitations/?cart=1`);
        await page.waitForURL("**/cart/");
        await ready();
        assert.equal(await cartItems().count(), 1);
        assert.match(await cartItems().innerText(), /அனிகா/);
        await open();
        await page.locator("#quick-person-0").fill("Second invitation");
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
        await page
          .locator("button[data-select]")
          .filter({ hasText: "Name 1" })
          .click();
        await page
          .locator('textarea[data-prop="text"]')
          .fill("Studio saved name");
        await page.locator('input[data-prop="size"]').fill("51");
        await page.locator('input[data-prop="size"]').press("Tab");
        await page.keyboard.press("Control+s");
        await page.locator("#studio-language").selectOption("en");
        await page.waitForURL(/language=en/);
        await ready();
        assert.equal(await page.locator("#studio-language").inputValue(), "en");
        await page.locator("#studio-language").selectOption("ta");
        await page.waitForURL(/language=ta/);
        await ready();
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
        await page
          .locator("button[data-select]")
          .filter({ hasText: "Name 1" })
          .click();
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
          await page.locator("#quick-person-0").inputValue(),
          "Second invitation",
        );
      },
    );
    await check("all six languages remain editable and isolated", async () => {
      for (const language of ["ta", "te", "kn", "ml", "hi", "en"]) {
        await open(language);
        await page.locator("#quick-heading").fill(`Heading ${language}`);
        assert.equal(
          await page.locator("#editor-art .invitation-heading").textContent(),
          `Heading ${language}`,
        );
        await page.locator(".dialog-close").click();
      }
      await open("ta");
      assert.equal(
        await page.locator("#quick-heading").inputValue(),
        "Heading ta",
      );
    });
    await check(
      "mobile preview, sticky actions, keyboard focus, reduced motion and accessibility",
      async () => {
        for (const width of [320, 390, 768]) {
          await page.setViewportSize({ width, height: 844 });
          await open("en");
          const bounds = await page.locator("#content-dialog").boundingBox();
          assert(bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
          assert(await page.locator("[data-quick-add]").isVisible());
          assert(await page.locator("#editor-art").isVisible());
          await page.locator("#quick-person-0").fill("Mobile preview");
          assert.equal(
            await page.locator("#editor-art .invitation-names").innerText(),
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
            .locator("#quick-closing")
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
          await page.locator("#quick-person-0").focus();
          await page.screenshot({
            path: `performance-results/quick-${name}-${width}.png`,
          });
        }
        await page.addScriptTag({
          path: require.resolve("axe-core/axe.min.js"),
        });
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
            await page.evaluate(() =>
              document
                .querySelector("#content-dialog")
                .contains(document.activeElement),
            ),
          );
        }
      },
    );
    await check(
      "storage failure keeps the editor and wording; retry commits successfully",
      async () => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await open("en");
        await page.evaluate(() => {
          window.originalSetItem = Storage.prototype.setItem;
          Storage.prototype.setItem = function () {
            throw new DOMException("Full", "QuotaExceededError");
          };
        });
        await page.locator("#quick-person-0").fill("Keep this wording");
        await page.locator("[data-quick-add]").click();
        assert.match(
          await page.locator("#personalization-status").innerText(),
          /could not be saved/,
        );
        assert.equal(
          await page.locator("#editor-art .invitation-names").innerText(),
          "Keep this wording",
        );
        assert.equal(
          await page.locator('[data-cart-state="saved"]').count(),
          0,
        );
        await page.evaluate(() => {
          Storage.prototype.setItem = window.originalSetItem;
        });
        await addAndVisitCart();
        assert.equal(await cartItems().count(), 3);
        await cartItems().first().locator("[data-cart-remove]").click();
        assert.equal(await cartItems().count(), 2);
        assert.deepEqual(errors, []);
      },
    );
    await check(
      "cart page waits for route styles after studio navigation",
      async () => {
        await page.goto(`${base}/studio/?design=1216&language=ta`);
        await ready();
        let releaseStyle;
        const delayed = new Promise((resolve) => {
          releaseStyle = resolve;
        });
        let styleRequested;
        const requested = new Promise((resolve) => {
          styleRequested = resolve;
        });
        await page.route("**/assets/premium.css", async (route) => {
          const response = await route.fetch();
          styleRequested();
          await delayed;
          await route.fulfill({ response });
        });
        try {
          await page.locator("#add-to-cart-button").click();
          await requested;
          // Retain the styled studio until cart assets are ready to commit.
          assert(await page.locator("#add-to-cart-button").isVisible());
          assert.equal(await page.locator("#content-dialog[open]").count(), 0);
          releaseStyle();
          await page.waitForURL("**/cart/");
          await ready();
          assert.equal(await page.locator("#content-dialog[open]").count(), 0);
          assert.equal(
            await page
              .locator(".cart-review")
              .evaluate((button) => getComputedStyle(button).backgroundColor),
            "rgb(234, 192, 128)",
          );
        } finally {
          releaseStyle();
          await page.unroute("**/assets/premium.css");
        }
      },
    );
    await check(
      "dismissed invitation links stay closed on refresh and history return",
      async () => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        for (const closeWith of ["button", "escape", "backdrop"]) {
          await page.goto(
            `${base}/e-invitations/?design=1216&language=ta&occasion=wedding&source=kept#collection`,
          );
          await ready();
          assert(await page.locator("#content-dialog").isVisible());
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
        // A deliberate new deep link still opens; dismissing it replaces the
        // current history entry instead of leaving an auto-open entry behind.
        await page.goto(`${base}/e-invitations/?design=1216&language=ta`);
        await ready();
        await page.reload();
        await ready();
        assert.match(
          await page.locator("#dialog-title").innerText(),
          /Little Krishna/,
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
      "closing a quick-edit deep link clears its restore parameters but keeps the draft",
      async () => {
        await open("en");
        await page.locator("#quick-person-0").fill("Saved after dismissal");
        const draft = await page.evaluate(() =>
          Object.keys(localStorage)
            .filter((key) => key.startsWith("vizha-personalization-v1:"))
            .map((key) => JSON.parse(localStorage.getItem(key)))
            .find(
              (value) =>
                !value.cartRevision &&
                value.basic?.people?.[0] === "Saved after dismissal",
            ),
        );
        assert(draft?.id);
        await page.goto(
          `${base}/e-invitations/?design=1216&language=en&edit=${draft.id}`,
        );
        await ready();
        assert.equal(
          await page.locator("#quick-person-0").inputValue(),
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
        assert.equal(
          await page.evaluate(
            (id) =>
              JSON.parse(localStorage.getItem(`vizha-personalization-v1:${id}`))
                .basic.people[0],
            draft.id,
          ),
          "Saved after dismissal",
        );
        await page.locator('[data-preview="1216"]').first().click();
        await page.locator("[data-personalize]").first().click();
        assert.equal(
          await page.locator("#quick-person-0").inputValue(),
          "Saved after dismissal",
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
        const snapshot = () =>
          page.evaluate(() =>
            Object.fromEntries(
              Object.keys(localStorage)
                .filter((key) => key.startsWith("vizha-cart-v1:"))
                .map((key) => [key, localStorage.getItem(key)]),
            ),
          );
        const before = await snapshot();
        await page.locator("#quick-person-0").fill("Confirmed in place");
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
        await page.locator("#quick-person-0").fill("Updated in place");
        assert.equal(await button.getAttribute("aria-disabled"), null);
        assert.match(await button.innerText(), /Update cart/);
        assert.equal(
          JSON.parse((await snapshot())[newKey]).basic.people[0],
          "Confirmed in place",
        );
        await page.emulateMedia({ reducedMotion: "reduce" });
        await button.click();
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
          JSON.parse(updated[newKey]).basic.people[0],
          "Updated in place",
        );
        assert.equal(page.url(), initialUrl);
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
