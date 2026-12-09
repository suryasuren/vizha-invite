import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";

const origin = process.env.AUDIT_URL;
assert.equal(new URL(origin).hostname, "127.0.0.1");
const directory = "performance-results/deferred-artwork";
await mkdir(directory, { recursive: true });
const results = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        reducedMotion: "reduce",
      });
      const requests = [],
        errors = [];
      page.on("request", (request) => {
        if (request.url().includes("occasion-ink-artwork"))
          requests.push(request.url());
      });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(() =>
        sessionStorage.setItem("vizha-nav-location-asked", "1"),
      );
      await page.goto(origin + "/");
      await page.locator('[data-ready="true"]').waitFor();
      await page.evaluate(() => document.fonts.ready);
      const section = page.locator(".vz-occ-banners");
      const before = await section.boundingBox();
      const initiallyOffscreen = before.y > 844 + 160;
      if (initiallyOffscreen)
        assert.equal(
          requests.length,
          0,
          "Offscreen decoration must not compete with the hero",
        );
      await section.scrollIntoViewIfNeeded();
      await page.waitForFunction(
        () =>
          !document
            .querySelector(".vz-occ-banners")
            .hasAttribute("data-deferred-background"),
      );
      const after = await section.boundingBox();
      // Firefox can round a fractional CSS pixel differently after scrolling.
      // Keep the tolerance below a hundredth of a pixel, not a visible shift.
      assert(Math.abs(after.width - before.width) < 0.01);
      assert(Math.abs(after.height - before.height) < 0.01);
      await page.evaluate(async () => {
        const element = document.querySelector(".vz-occasion-art");
        const background = getComputedStyle(element).backgroundImage;
        if (!background.includes("occasion-ink-artwork"))
          throw Error("Artwork was not restored");
        // Await the actual sprite URLs before retaining the visual evidence.
        const urls = [...background.matchAll(/url\("?([^"\)]+)"?\)/g)].map(
          (match) => match[1],
        );
        await Promise.all(
          urls.map((src) => {
            const image = new Image();
            image.src = src;
            return image.decode();
          }),
        );
      });
      assert(requests.length > 0);
      await section.screenshot({ path: `${directory}/${name}-${width}.png` });
      assert.deepEqual(errors, []);
      results.push({
        browser: name,
        width,
        status: "PASS",
        deferredRequests: requests.length,
        layoutStable: true,
        initiallyOffscreen,
      });
      await page.close();
    }
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.goto(origin + "/");
    assert(
      (
        await page
          .locator(".vz-occasion-art")
          .first()
          .evaluate((element) => getComputedStyle(element).backgroundImage)
      ).includes("occasion-ink-artwork"),
    );
    results.push({
      browser: name,
      scenario: "no-JavaScript artwork fallback",
      status: "PASS",
    });
    await page.close();
  } finally {
    await browser.close();
    await writeFile(
      `${directory}/results.json`,
      JSON.stringify(
        { status: results.length === 9 ? "PASS" : "INCOMPLETE", results },
        null,
        2,
      ),
    );
  }
}
console.log(
  "Deferred artwork: all browser, viewport, layout and no-JavaScript checks passed.",
);
