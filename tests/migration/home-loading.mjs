import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.AUDIT_URL;
assert.equal(new URL(base).hostname, "127.0.0.1");

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const [width, height, density] of [
    [1350, 810, 1],
    [390, 844, 2],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: density,
      reducedMotion: "reduce",
    });
    await page
      .context()
      .addCookies([
        { name: "vizha_next_hero", value: "housewarming", url: base },
      ]);
    const errors = [];
    const heroes = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (
        response.request().resourceType() === "image" &&
        response.url().includes("hero-")
      )
        heroes.push(response);
    });
    const response = await page.goto(base + "/");
    const headers = response.headers();
    assert.match(headers["cache-control"], /private, no-store/);
    assert.match(
      headers.link,
      /<\/assets\/style-bundles\/home-[a-f0-9]+\.css>; rel=preload; as=style/,
    );
    const html = await response.text();
    assert.equal(
      html.match(/<main\b/g)?.length,
      1,
      "Do not stream a duplicate storefront",
    );
    assert.match(
      html,
      /<!--email_off--><a href="mailto:vizhainvites2026@gmail\.com">vizhainvites2026@gmail\.com<\/a><!--\/email_off-->/,
    );
    await page.locator('[data-ready="true"]').waitFor();
    const image = page.locator(".vh-invite-art img.is-visible");
    await image.evaluate((img) => img.decode());
    assert.equal(heroes.length, 1);
    assert.equal(
      heroes[0].url(),
      await image.evaluate((img) => img.currentSrc),
    );
    assert.match(
      heroes[0].url(),
      /\/optimized\/hero-housewarming-[a-f0-9]+-\d+\.avif$/,
    );
    assert.equal(heroes[0].headers()["content-type"], "image/avif");
    const bytes = (await heroes[0].body()).length;
    assert(bytes < 100 * 1024);
    const preloads = await page
      .locator("link[rel=preload][as=font]")
      .evaluateAll((nodes) => nodes.map((link) => link.href));
    assert(preloads.length <= 4);
    assert(
      preloads.some((href) => href.includes("/latin-reference-3-")),
      "Preload the announcement font",
    );
    const css = await page
      .locator("link[data-initial-route-style]")
      .getAttribute("href");
    for (const asset of [base + css, heroes[0].url(), ...preloads]) {
      const head = await page.request.head(asset);
      assert.equal(head.status(), 200);
      assert.match(
        head.headers()["cache-control"],
        /public, max-age=31536000, immutable/,
      );
    }
    const toggle = page.locator(".vh-invite-art");
    assert(await toggle.isDisabled());
    if (width === 1350) {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await toggle.click();
      await page
        .getByRole("button", { name: "Resume invitation slideshow" })
        .waitFor();
      await page.clock.install();
      await page.clock.runFor(6500);
      assert.equal(heroes.length, 1, "Paused slides must not prefetch");
      await toggle.click();
      await page.clock.runFor(6100);
      await page
        .locator('.vh-invite-art img[alt="Peacock invitation fan"]')
        .waitFor();
      assert.equal(heroes.length, 2, "Resume advances once");
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS homepage",
      width,
      "px, one hero,",
      bytes,
      "bytes, early CSS, versioned assets and email",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
