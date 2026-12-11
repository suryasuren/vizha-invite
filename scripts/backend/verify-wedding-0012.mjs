import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const root = resolve(process.argv[2] || ""),
  origin = "http://127.0.0.1:5173";
if (!root.endsWith("/VI-01-0012"))
  throw Error("Pass the VI-01-0012 directory.");
const response = await fetch(origin + "/api/catalogue/?category=wedding");
assert.equal(response.status, 200);
const catalogue = await response.json(),
  product = catalogue.products.find((p) => p.code === "VI-01-0012");
assert(product);
assert.equal(product.name, "VI-01-0012");
assert.equal(product.designId, 12);
assert.equal(product.unitAmount, 24900);
assert.deepEqual(
  product.categories.map((c) => c.slug),
  ["wedding"],
);
const receipt = JSON.parse(
  await readFile(resolve(root, "publication.json"), "utf8"),
);
const template = await (await fetch(receipt.templateURL)).json();
assert.equal(template.height, 2200);
assert.equal(template.width, 1600);
assert.equal(template.pages.length, 0);
const quotes = template.layers.filter((l) => l.label.startsWith("Thirukkural"));
assert.equal(quotes.length, 2);
for (const q of quotes) {
  assert.equal(q.x, 55);
  assert.equal(q.opacity, 0.65);
  assert.equal(q.align, "left");
  assert.equal(q.type, "text");
}
assert(template.layers.every((l) => !l.locked && !l.hidden));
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
    await page.goto(origin + "/e-invitations/?design=12", {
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
          images.length === 7 &&
          images.every((i) => i.complete && i.naturalWidth > 0)
        );
      },
      {},
      { timeout: 60000 },
    );
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await frame.locator(".studio-object").count(), 19);
    assert((await frame.innerText()).includes("ஆதவன்"));
    assert((await frame.innerText()).includes("மதிவதனி"));
    assert(!(await frame.innerText()).includes("என்கிற சூர்யா"));
    const missingFonts = await page.evaluate(() =>
      [...document.fonts]
        .filter(
          (f) => f.family.includes("WeddingTwelve") && f.status !== "loaded",
        )
        .map((f) => f.family),
    );
    assert.deepEqual(missingFonts, []);
    await page.screenshot({
      path: resolve(root, `reports/published-preview-${width}.png`),
    });
    const personalize = page
      .locator("#content-dialog [data-personalize]")
      .first();
    if (await personalize.count()) await personalize.click();
    const fields = page.locator("#content-dialog [data-wording]");
    await fields.first().waitFor({ timeout: 30000 });
    assert.equal(await fields.count(), 12);
    const inputs = await fields.evaluateAll((nodes) =>
      nodes.map((n) => ({ key: n.dataset.wording, value: n.value })),
    );
    const nameKey = inputs.find((i) => i.value === "ஆதவன்").key;
    const nameField = page.locator(`[data-wording="${nameKey}"]`);
    await nameField.fill("ஆதவன் குமார்");
    await page.waitForFunction(() =>
      document
        .querySelector(".invitation-preview-frame")
        .textContent.includes("ஆதவன் குமார்"),
    );
    await nameField.fill("ஆதவன்");
    for (const q of quotes) {
      const opacity = await frame
        .locator(`[data-layer="${q.id}"]`)
        .evaluate((el) => getComputedStyle(el).opacity);
      assert.equal(Number(opacity), 0.65);
    }
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    results.push({
      width,
      components: 19,
      images: 7,
      editableTextFields: 12,
      editableQRFields: 0,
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
  previewURL: origin + "/e-invitations/?design=12",
  checks: results,
};
await writeFile(
  resolve(root, "reports/published-verification.json"),
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report));
