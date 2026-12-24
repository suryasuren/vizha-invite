import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";

const base = process.env.AUDIT_URL || "http://127.0.0.1:5173";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
await mkdir("performance-results/login-success", { recursive: true });

for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  if (process.env.BROWSER && process.env.BROWSER !== name) continue;
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const page = await browser.newPage({
        viewport:
          reducedMotion === "reduce"
            ? { width: 390, height: 844 }
            : { width: 1440, height: 900 },
        reducedMotion,
      });
      const errors = [];
      page.on("pageerror", (error) => {
        if (
          error.message.includes("/__nextjs_original-stack-frames") &&
          error.message.includes("access control checks")
        ) {
          console.warn("Next dev overlay:", error.message);
          return;
        }
        errors.push(error.message);
      });
      // Keep sign-in local and control request latency without sending a real code.
      const email = "preview@example.invalid";
      const send = Promise.withResolvers();
      const verify = Promise.withResolvers();
      let signedIn = false;
      let sendCount = 0;
      // The destination header reads the signed-in user's cart on arrival.
      await page.route("**/api/cart/", (route) =>
        route.fulfill({
          json: { userId: "fixture", revision: 0, items: [], products: [] },
        }),
      );
      await page.route("**/api/session/", (route) =>
        route.fulfill({
          json: signedIn
            ? {
                user: { id: "fixture", email, name: "Arun" },
                profile: null,
                needsOnboarding: false,
                environment: "staging",
              }
            : { user: null },
        }),
      );
      await page.route(
        "**/api/auth/email-otp/send-verification-otp/",
        async (route) => {
          sendCount++;
          await send.promise;
          await route.fulfill({ json: { ok: true, expiresIn: 300 } });
        },
      );
      await page.route("**/api/auth/sign-in/email-otp/", async (route) => {
        await verify.promise;
        signedIn = route.request().postDataJSON().otp === "123456";
        await route.fulfill(
          signedIn
            ? { json: { ok: true } }
            : {
                status: 400,
                json: { error: "Invalid code", code: "INVALID_OTP" },
              },
        );
      });
      await page.goto(`${base}/terms/`, { waitUntil: "domcontentloaded" });
      await page.locator('[data-ready="true"]').waitFor();
      await page.waitForLoadState("networkidle");
      await page.goto(`${base}/login/`, { waitUntil: "domcontentloaded" });
      await page.locator('[data-ready="true"]').waitFor();
      await page.evaluate(() => document.fonts.ready);
      const card = page.locator(".login-card");
      const initial = await card.boundingBox();
      const controls = page.locator(".login-controls button");
      const playback = page.locator(".login-playback");
      const reduced = reducedMotion === "reduce";
      assert.equal(await playback.locator("svg").count(), 0);
      assert.ok((await playback.boundingBox()).y < 0);
      assert.equal(
        await playback.textContent(),
        reduced ? "Play slideshow" : "Pause slideshow",
      );
      assert.equal(
        await page.locator(".login-explore").getAttribute("href"),
        "/e-invitations/",
      );
      await page
        .locator(".login-scenery img")
        .first()
        .evaluate((image) => image.decode());
      await page.screenshot({
        path: `performance-results/login-success/hero-${name}-${reducedMotion}.png`,
        fullPage: true,
      });
      const emailInput = page.locator("#email");
      const emailButton = page.locator('#auth-form [type="submit"]');
      const codeInput = page.locator("#verification-code");
      const codeButton = page.locator('#code-form [type="submit"]');
      async function checkProcessing(button, bounds) {
        assert.equal(await button.isDisabled(), true);
        assert.equal(await button.getAttribute("aria-busy"), "true");
        const loadingBounds = await button.boundingBox();
        assert.equal(loadingBounds.width, bounds.width);
        assert.equal(loadingBounds.height, bounds.height);
        const shimmer = await button.evaluate((element) => {
          const style = getComputedStyle(element, "::after");
          return {
            fullHeight: parseFloat(style.height) === element.clientHeight,
            animation: style.animationName,
          };
        });
        assert.deepEqual(shimmer, {
          fullHeight: true,
          animation: reduced ? "none" : "login-shimmer",
        });
      }
      assert.equal(await emailButton.isDisabled(), true);
      for (const value of [
        "guest",
        "guest@",
        "guest@domain",
        "a..b@test.com",
        "",
      ]) {
        await emailInput.fill(value);
        assert.equal(await emailButton.isDisabled(), true);
      }
      await emailInput.press("Enter");
      assert.equal(sendCount, 0);
      assert.equal(await page.locator("#login-error").isVisible(), false);
      const emailSurface = () =>
        emailInput.evaluate((input) => {
          const style = getComputedStyle(input);
          return [style.backgroundColor, style.boxShadow];
        });
      const normalSurface = await emailSurface();
      // The submit handler also guards direct submissions without a button click.
      await page.locator("#auth-form").evaluate((form) => form.requestSubmit());
      assert.equal(await emailInput.getAttribute("aria-invalid"), "true");
      assert.equal(await page.locator("#login-error").isVisible(), true);
      assert.deepEqual(await emailSurface(), normalSurface);
      await emailInput.blur();
      assert.deepEqual(await emailSurface(), normalSurface);
      await emailInput.fill("guest+test@example.co.in");
      assert.equal(await emailButton.isEnabled(), true);
      await emailInput.fill("guest+test@");
      assert.equal(await emailButton.isDisabled(), true);
      await emailInput.fill(email);
      assert.equal(await emailButton.isEnabled(), true);
      assert.equal(await emailInput.getAttribute("aria-invalid"), null);
      assert.equal(await controls.count(), 5);
      assert.equal(await page.locator(".login-story video").count(), 0);
      if (!reduced) {
        await page
          .getByRole("heading", { name: "Video invitations", exact: true })
          .waitFor({ timeout: 10000 });
        assert.equal(
          await page
            .locator("#email")
            .evaluate((el) => document.activeElement === el),
          true,
        );
        await playback.focus();
        await playback.press("Enter");
      }
      assert.equal(await playback.textContent(), "Play slideshow");
      const stacked = page.viewportSize().width <= 800;
      assert.equal(await page.locator(".login-controls").isVisible(), !stacked);
      if (stacked) {
        for (const selector of ["#auth-title", "#auth-intro"]) {
          assert.equal(
            await page
              .locator(selector)
              .evaluate((el) => getComputedStyle(el).textAlign),
            "left",
          );
        }
      }
      const formats = [
        "Digital invitations",
        "Video invitations",
        "Wedding websites",
        "3D video invitations",
        "3D walk-in invites",
      ];
      for (const [index, name] of formats.entries()) {
        if (stacked && index > 0) break;
        if (!stacked) await controls.nth(index).click();
        await page.getByRole("heading", { name, exact: true }).waitFor();
        const current = page.locator('.login-phrases [data-active="true"]');
        assert.equal(
          await current.locator("p").innerText(),
          index === 0
            ? "Personalise your invite in one of six languages."
            : "Coming soon",
        );
        await page
          .locator('.login-scenery img[data-active="true"]')
          .evaluate((image) => image.decode());
        assert.equal(
          await controls.nth(index).getAttribute("aria-pressed"),
          "true",
        );
        assert.deepEqual(await card.boundingBox(), initial);
      }
      assert.equal(await page.locator("#email").inputValue(), email);
      assert.deepEqual(await card.boundingBox(), initial);
      const originalBounds = await emailButton.boundingBox();
      await emailButton.click();
      await checkProcessing(emailButton, originalBounds);
      assert.equal(await page.locator("#email").getAttribute("readonly"), "");
      await page.locator("#auth-form").evaluate((form) => form.requestSubmit());
      await page.screenshot({
        path: `performance-results/login-success/loading-${name}-${reducedMotion}.png`,
        fullPage: true,
      });
      send.resolve();
      await page.locator("#verification-step").waitFor();
      assert.equal(sendCount, 1);
      assert.equal(await codeButton.isDisabled(), true);
      for (const value of ["567", "12a456", "12345"]) {
        await codeInput.fill(value);
        assert.equal(await codeButton.isDisabled(), true);
      }
      await codeInput.press("Enter");
      assert.equal(await page.locator("#login-error").isVisible(), false);
      await codeInput.fill("000000");
      assert.equal(await codeButton.isEnabled(), true);
      await codeInput.press("Backspace");
      assert.equal(await codeButton.isDisabled(), true);
      await codeInput.fill("000000");
      const codeBounds = await codeButton.boundingBox();
      await codeButton.click();
      await checkProcessing(codeButton, codeBounds);
      verify.resolve();
      await page.locator("#login-error").waitFor();
      assert.equal(await codeButton.isEnabled(), true);
      assert.equal(await codeButton.getAttribute("aria-busy"), null);
      assert.equal(new URL(page.url()).pathname, "/login/");
      assert.equal(await page.locator("#login-error").isVisible(), true);
      assert.equal(await page.locator("#complete-step").count(), 0);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        ),
        false,
      );
      await codeInput.fill("123456");
      await page.evaluate(() => {
        window.addEventListener(
          "vizha:route-pending",
          () => {
            const button = document.querySelector('#code-form [type="submit"]');
            if (
              button?.getAttribute("aria-busy") === "true" &&
              !document.querySelector("#verification-step").hidden
            )
              sessionStorage.setItem("direct-login", "true");
          },
          { once: true },
        );
      });
      await codeButton.click();
      await page.waitForURL(`${base}/`, { timeout: 10000 });
      await page.locator('[data-ready="true"]').waitFor();
      assert.equal(
        await page.evaluate(() => sessionStorage.getItem("direct-login")),
        "true",
      );
      await page.waitForLoadState("networkidle");
      await page.goBack();
      assert.equal(new URL(page.url()).pathname, "/terms/");
      assert.deepEqual(errors, []);
      await page.close();
      console.log(
        `PASS ${name} ${reducedMotion}: invalid code, direct home redirect, history`,
      );
    }
  } finally {
    await browser.close();
  }
}
