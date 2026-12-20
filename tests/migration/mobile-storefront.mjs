import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { installAxe } from "../helpers/accessibility.mjs";
import { verifyStudioTargetAlternatives } from "../helpers/studio-accessibility.mjs";

const origin = process.env.AUDIT_URL || "http://127.0.0.1:5173";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));

for (const [name, engine] of Object.entries({ chromium, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(12000);
    await page.addInitScript(() =>
      sessionStorage.setItem("vizha-nav-location-asked", "1"),
    );
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    async function visit(path) {
      // Finish the cart's session lookup before replacing the document in WebKit.
      const session = page.waitForResponse("**/api/session/");
      const response = await page.goto(origin + path);
      assert.equal(response.status(), 200);
      await page.locator('[data-ready="true"]').waitFor();
      const lookup = await session;
      assert.equal(lookup.status(), 200);
      await lookup.finished();
      await page.evaluate(() => document.fonts.ready);
    }
    async function checkWidth() {
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    async function checkTargets(selector) {
      const controls = await page.locator(selector).evaluateAll((nodes) =>
        nodes.map((node) => {
          const r = node.getBoundingClientRect();
          return {
            name: node.getAttribute("aria-label") || node.textContent.trim(),
            width: r.width,
            height: r.height,
            left: r.left,
            right: r.right,
          };
        }),
      );
      assert(controls.length);
      for (const box of controls) {
        assert(
          box.width >= 44 &&
            box.height >= 44 &&
            box.left >= 0 &&
            box.right <= page.viewportSize().width,
          JSON.stringify(box),
        );
      }
    }
    for (const lang of ["en", "ta", "ml", "te", "kn", "hi"]) {
      await page
        .context()
        .addCookies([
          { name: "vizha-site-language", value: lang, url: origin },
        ]);
      await visit("/");
      assert.equal(
        await page.locator(".vz-header").getAttribute("data-site-language"),
        lang,
      );
      await checkWidth();
      await checkTargets(
        ".vz-header .icon-button:visible,.vh-invite-actions a,.fs-see-all",
      );
    }
    console.log("PASS", name, "six storefront languages at 320px");
    await visit("/studio/?design=1&language=ta");
    const tap = (selector) => page.locator(selector).first().tap();
    const panel = (area) => tap(`[data-mobile="${area}"]`);
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [667, 320],
      [844, 390],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const stage = document.querySelector("#stage").getBoundingClientRect();
        const art = document
          .querySelector("#canvas-wrap .studio-card")
          ?.getBoundingClientRect();
        return (
          art?.height > 0 &&
          art.left >= stage.left - 1 &&
          art.right <= stage.right + 1 &&
          art.top >= stage.top - 1 &&
          art.bottom <= stage.bottom + 1
        );
      });
      await checkWidth();
      await checkTargets(
        ".studio-mobile-nav button, #add-to-cart-button, #preview-button, #back-link, #undo, #redo, #zoom-in, #zoom-out, #zoom-fit",
      );
      assert.equal(
        await page
          .locator("#page-strip .studio-object, #page-strip .page-close")
          .count(),
        0,
      );
    }
    await installAxe(page);
    const issues = await page.evaluate(
      async () =>
        (
          await window.axe.run({
            runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
          })
        ).violations,
    );
    const review = await verifyStudioTargetAlternatives(page, issues);
    assert.deepEqual(
      review.remaining.map((v) => v.id),
      [],
    );
    console.log(
      "PASS",
      name,
      "fitted artwork and touch controls, equivalent layer buttons verified",
      review.exceptions.length,
    );
    await panel("details");
    const nameField = page.locator('[data-detail="p1-layer-14"]');
    await nameField.fill("அருண்");
    // Desktop browser emulation does not raise a real on-screen keyboard.
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, "height", {
        value: 330,
        configurable: true,
      });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await page.waitForFunction(() => {
      const box = document.activeElement.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= visualViewport.height;
    });
    await page.evaluate(() => {
      delete visualViewport.height;
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await nameField.blur();
    await panel("canvas");
    assert.match(await page.locator("#canvas-wrap").textContent(), /அருண்/);
    await panel("tools");
    await tap('[data-select="p1-layer-14"]');
    await panel("properties");
    const wording = page.locator(
      '#properties [data-inspector-section="wording"] textarea',
    );
    await wording.waitFor();
    assert((await wording.boundingBox()).y < 450);
    await page.keyboard.press("Escape");
    await tap('#page-strip [data-tool="page"][aria-pressed="false"]');
    await tap("#preview-button");
    await tap("#close-preview");
    await panel("insert");
    await tap('[data-tab="qr"]');
    await page.locator("#qr-value").fill("https://example.org/invitation");
    await tap("#qr-generate");
    await tap("#qr-insert");
    await tap('[data-action="edit-qr"]');
    assert(await page.locator("#qr-value").isVisible());
    await panel("tools");
    await tap('[data-tab="pages"]');
    await page.locator('#pages-panel [data-tool="delete-page"]').waitFor();
    await panel("canvas");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator("#page-strip .page-mini").first().waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      name,
      "mobile editing, pages, preview, QR replacement and desktop restoration",
    );
  } finally {
    await browser.close();
  }
}
