import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
const out = "performance-results/studio-render-parity";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--disable-gpu"],
});
const results = [];
try {
  for (const width of [1440, 390]) {
    let before;
    for (const skip of [true, false]) {
      const context = await browser.newContext({
        viewport: { width, height: width === 1440 ? 900 : 844 },
        reducedMotion: "reduce",
        isMobile: width < 500,
        hasTouch: width < 500,
      });
      const page = await context.newPage();
      await page.addInitScript((skip) => {
        sessionStorage.setItem("vizha-nav-location-asked", "1");
        // Skip only early artwork; the full editor still reads genuine empty storage.
        if (skip) {
          const get = Storage.prototype.getItem;
          let first = true;
          Storage.prototype.getItem = function (key) {
            if (key === "vizha-studio-v1:1:ta" && first) {
              first = false;
              return "{";
            }
            return get.call(this, key);
          };
        }
      }, skip);
      await page.goto(process.env.AUDIT_URL + "/studio/?design=1&language=ta");
      await page.locator("[data-ready=true]").waitFor();
      await page.evaluate(async () => {
        for (const i of document.images) i.loading = "eager";
        await Promise.allSettled([...document.images].map((i) => i.decode()));
        await document.fonts.ready;
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
      });
      await page.waitForTimeout(100);
      const details = await page.evaluate(() => ({
        html: document.querySelector("#canvas-wrap").outerHTML,
        images: [...document.querySelectorAll("#canvas-wrap img")].map((e) => ({
          src: e.currentSrc,
          naturalWidth: e.naturalWidth,
          naturalHeight: e.naturalHeight,
          rect: e.getBoundingClientRect().toJSON(),
          style: getComputedStyle(e).cssText,
        })),
        canvas: document
          .querySelector("#canvas-wrap")
          .getBoundingClientRect()
          .toJSON(),
      }));
      const file = `${out}/${width}-${skip ? "without" : "with"}.png`;
      await page.screenshot({
        path: file,
        fullPage: true,
        animations: "disabled",
      });
      const pic = PNG.sync.read(await readFile(file));
      await writeFile(file + ".json", JSON.stringify(details, null, 2));
      if (skip) before = { details, pic };
      else {
        const changed = pixelmatch(
          before.pic.data,
          pic.data,
          null,
          pic.width,
          pic.height,
          { threshold: 0, includeAA: true },
        );
        results.push({
          width,
          changed,
          htmlSame: before.details.html === details.html,
          imagesSame:
            JSON.stringify(before.details.images) ===
            JSON.stringify(details.images),
          canvasSame:
            JSON.stringify(before.details.canvas) ===
            JSON.stringify(details.canvas),
        });
        console.log(JSON.stringify(results.at(-1)));
        assert.equal(changed, 0, "Early preview must preserve final pixels");
        assert(results.at(-1).htmlSame);
        assert(results.at(-1).imagesSame);
        assert(results.at(-1).canvasSame);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  await writeFile(out + "/result.json", JSON.stringify(results, null, 2));
}
