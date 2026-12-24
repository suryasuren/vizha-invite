import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { installAxe } from "../helpers/accessibility.mjs";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() =>
      sessionStorage.setItem("vizha-nav-location-asked", "1"),
    );
    await page.goto(`${base}/login/`);
    await page.locator("[data-ready=true]").waitFor();
    for (let attempt = 0; attempt < 2; attempt++) {
      assert.equal(
        await page.locator('#auth-form [type="submit"]').isDisabled(),
        true,
      );
      await page.locator("#auth-form").evaluate((form) => form.requestSubmit());
      await page.waitForFunction(
        () =>
          document.querySelector(".app-notification-message")?.textContent ===
          "Enter your email address to continue.",
      );
      assert.equal(await page.locator(".app-notification").count(), 1);
    }
    assert.equal(
      await page.locator("#email").getAttribute("aria-invalid"),
      "true",
    );
    const bounds = await page.locator(".app-notification").boundingBox();
    assert(
      bounds &&
        bounds.x >= 0 &&
        bounds.x + bounds.width <= 390 &&
        bounds.y <= 16,
    );
    assert.equal(
      await page
        .locator(".app-notification")
        .evaluate((el) => getComputedStyle(el).animationName),
      "none",
    );
    await installAxe(page);
    assert.deepEqual(
      await page.evaluate(async () =>
        (
          await window.axe.run(document.querySelector(".app-notification"), {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
          })
        ).violations.map((v) => v.id),
      ),
      [],
    );
    await page.locator(".app-notification-close").focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator(".app-notification").count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.id), "email");
    assert.equal(
      await page.locator("#email").getAttribute("aria-invalid"),
      "true",
    );
    await page.locator("#email").fill("guest@example.com");
    assert.equal(
      await page.locator("#email").getAttribute("aria-invalid"),
      null,
    );
    await page.locator("#email").fill("");
    await page.locator("#auth-form").evaluate((form) => form.requestSubmit());
    await page.locator(".app-notification").waitFor();
    await page.locator(".login-brand").click();
    await page.waitForURL(`${base}/`);
    await page.locator("[data-ready=true]").waitFor();
    assert.equal(await page.locator(".app-notification").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${name} shared mobile error toast, validation styling, keyboard dismissal, reduced motion, accessibility and navigation cleanup`,
    );
  } finally {
    await browser.close();
  }
}
