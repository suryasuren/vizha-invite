import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const root = resolve(process.argv[2] || ""),
  origin = "http://127.0.0.1:5173";
if (!root.endsWith("/VI-01-0009"))
  throw Error("Pass the VI-01-0009 directory.");
const response = await fetch(origin + "/api/catalogue/?category=wedding");
assert.equal(response.status, 200);
const catalogue = await response.json(),
  product = catalogue.products.find((p) => p.code === "VI-01-0009");
assert(product);
assert.equal(product.name, "VI-01-0009");
assert.equal(product.designId, 9);
assert.equal(product.unitAmount, 24900);
assert.deepEqual(
  product.categories.map((c) => c.slug),
  ["wedding"],
);
const result = await (await fetch(product.previewImage)).arrayBuffer();
assert(result.byteLength > 1000);
const results = [];
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 1000 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin + "/e-invitations/?design=9", {
      waitUntil: "domcontentloaded",
    });
    await page.locator("#content-dialog[open]").waitFor({ timeout: 60000 });
    const frame = page.locator(".invitation-preview-frame");
    await frame.locator(".studio-object").first().waitFor({ timeout: 60000 });
    await page.waitForFunction(
      () => {
        const images = [
          ...document.querySelectorAll(".invitation-preview-frame img"),
        ];
        return (
          images.length === 14 &&
          images.every((i) => i.complete && i.naturalWidth > 0)
        );
      },
      {},
      { timeout: 60000 },
    );
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await frame.locator(".studio-object").count(), 26);
    assert((await frame.innerText()).includes("கார்த்திகேயன்"));
    assert((await frame.innerText()).includes("பவித்ரா"));
    assert(!(await frame.innerText()).includes("என்கிற சூர்யா"));
    const missingFonts = await page.evaluate(() =>
      [...document.fonts]
        .filter(
          (f) => f.family.includes("WeddingNine") && f.status !== "loaded",
        )
        .map((f) => f.family),
    );
    assert.deepEqual(missingFonts, []);
    await page.screenshot({
      path: resolve(root, `remove-brown-border/published-preview-${width}.png`),
    });
    const personalize = page
      .locator("#content-dialog [data-personalize]")
      .first();
    if (await personalize.count()) await personalize.click();
    const fields = page.locator("#content-dialog [data-wording]");
    await fields.first().waitFor({ timeout: 30000 });
    assert.equal(await fields.count(), 12);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    results.push({
      width,
      components: 26,
      images: 14,
      editableTextFields: 12,
      missingFonts,
      errors,
    });
    await page.close();
  }
} finally {
  await browser.close();
}
const report = {
  published: true,
  code: product.code,
  name: product.name,
  category: "wedding",
  price: 249,
  origin,
  previewURL: origin + "/e-invitations/?design=9",
  checks: results,
};
await writeFile(
  resolve(root, "remove-brown-border/published-verification.json"),
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report));
