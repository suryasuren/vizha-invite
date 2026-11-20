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
        // WebKit can block Next's development-only stack-frame overlay request.
        if (
          error.message.includes("/__nextjs_original-stack-frames") &&
          error.message.includes("access control checks")
        ) {
          console.warn("Next dev overlay:", error.message);
          return;
        }
        errors.push(error.message);
      });
      await page.goto(`${base}/account/`);
      await page.locator('[data-ready="true"]').waitFor();
      await page.goto(`${base}/login/`);
      await page.locator('[data-ready="true"]').waitFor();
      await page.locator("#google-signin").click();
      assert.equal(
        await page.locator("#google-signin").getAttribute("aria-busy"),
        "true",
      );
      await page.locator("#google-status").waitFor();
      assert.equal(await page.locator("#google-signin").isEnabled(), true);
      await page.locator("#email").fill("preview@example.com");
      const emailButton = page.locator('#auth-form [type="submit"]');
      const originalBounds = await emailButton.boundingBox();
      const started = Date.now();
      await page.locator('#auth-form [type="submit"]').click();
      assert.equal(await emailButton.getAttribute("aria-busy"), "true");
      assert.equal(await emailButton.isDisabled(), true);
      const loadingBounds = await emailButton.boundingBox();
      assert.equal(loadingBounds.width, originalBounds.width);
      assert.equal(loadingBounds.height, originalBounds.height);
      assert.equal(await page.locator("#email").getAttribute("readonly"), "");
      const spinner = await emailButton.evaluate(
        (button) => getComputedStyle(button, "::after").animationName,
      );
      assert.equal(spinner !== "none", reducedMotion === "no-preference");
      await page.locator("#auth-form").evaluate((form) => form.requestSubmit());
      await page.screenshot({
        path: `performance-results/login-success/loading-${name}-${reducedMotion}.png`,
        fullPage: true,
      });
      await page.locator("#verification-step").waitFor();
      assert(
        Date.now() - started >= 2400,
        "Email preparation must show loading before advancing",
      );
      await page.locator("#verification-code").fill("000000");
      await page.locator('#code-form [type="submit"]').click();
      assert.equal(
        await page
          .locator('#code-form [type="submit"]')
          .getAttribute("aria-busy"),
        "true",
      );
      await page.locator("#code-error").waitFor();
      assert.equal(
        await page.locator('#code-form [type="submit"]').isEnabled(),
        true,
      );
      assert.equal(new URL(page.url()).pathname, "/login/");
      assert.equal(await page.locator("#code-error").isVisible(), true);
      assert.equal(await page.locator("#complete-step").isVisible(), false);

      await page.locator("#verification-code").fill("123456");
      const verificationStarted = Date.now();
      await page.locator('#code-form [type="submit"]').click();
      await page.locator("#complete-step").waitFor();
      assert(
        Date.now() - verificationStarted >= 2400,
        "Verification must show loading before success",
      );
      // A duplicate submission must not restart verification or navigation.
      await page.locator("#code-form").evaluate((form) => form.requestSubmit());
      assert.equal(await page.locator(".login-caption").isVisible(), false);
      assert.equal(await page.locator("#code-error").isVisible(), false);
      const animated = await page
        .locator(".login-complete-check")
        .evaluate(
          (element) => getComputedStyle(element).animationName !== "none",
        );
      assert.equal(animated, reducedMotion === "no-preference");
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        ),
        false,
      );
      await page.waitForTimeout(850);
      await page.screenshot({
        path: `performance-results/login-success/${name}-${reducedMotion}.png`,
        fullPage: true,
      });
      await page.waitForURL(`${base}/`, { timeout: 10000 });
      await page.goBack();
      assert.equal(new URL(page.url()).pathname, "/account/");
      assert.deepEqual(errors, []);
      await page.close();
      console.log(
        `PASS ${name} ${reducedMotion}: invalid code, success, motion, home redirect, history`,
      );
    }
  } finally {
    await browser.close();
  }
}
