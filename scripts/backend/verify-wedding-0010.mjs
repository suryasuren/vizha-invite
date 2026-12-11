import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root = resolve(process.argv[2] || ""),
  origin = "http://127.0.0.1:5173";
if (!root.endsWith("/VI-01-0010")) throw Error("Pass VI-01-0010 directory");
const receipt = JSON.parse(
  await readFile(resolve(root, "publication.json"), "utf8"),
);
const response = await fetch(origin + "/api/catalogue/?category=wedding");
assert.equal(response.status, 200);
const catalogue = await response.json(),
  product = catalogue.products.find((p) => p.code === "VI-01-0010");
assert(product);
assert.equal(product.designId, 10);
assert.equal(product.unitAmount, 24900);
assert.deepEqual(
  product.categories.map((c) => c.slug),
  ["wedding"],
);
const template = await (await fetch(receipt.templateURL)).json(),
  docs = [template, ...template.pages];
assert.equal(docs.length, 2);
assert.equal(docs.flatMap((p) => p.layers).length, 49);
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  checks = [];
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
        viewport: { width, height: 1000 },
        reducedMotion: "reduce",
      }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin + "/e-invitations/?design=10", {
      waitUntil: "domcontentloaded",
    });
    await page.locator("#content-dialog[open]").waitFor({ timeout: 60000 });
    const frame = page.locator(".invitation-preview-frame");
    async function ready(i) {
      await page.waitForFunction(
        ({ i, n }) =>
          document.querySelector("#content-dialog").dataset
            .invitationPageIndex === String(i) &&
          document.querySelectorAll(".invitation-preview-frame .studio-object")
            .length === n,
        { i, n: docs[i].layers.length },
        { timeout: 60000 },
      );
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll(".invitation-preview-frame img")].every(
            (img) => img.complete && img.naturalWidth > 0,
          ),
        {},
        { timeout: 60000 },
      );
      await page.evaluate(() => document.fonts.ready);
    }
    await ready(0);
    assert((await frame.innerText()).includes("இளமாறன்"));
    assert((await frame.innerText()).includes("பூங்குழலி"));
    for (let i = 0; i < 2; i++) {
      await page
        .locator(`#content-dialog button[data-invitation-page="${i}"]`)
        .click();
      await ready(i);
      await page.screenshot({
        path: resolve(root, `reports/published-page-${i + 1}-${width}.png`),
      });
    }
    await page.locator("#content-dialog [data-personalize]").first().click();
    for (let i = 0; i < 2; i++) {
      await page
        .locator(`#content-dialog button[data-invitation-page="${i}"]`)
        .click();
      await ready(i);
      const fields = page.locator("#content-dialog [data-wording]");
      await fields.first().waitFor({ timeout: 30000 });
      assert.equal(await fields.count(), i === 0 ? 5 : 20);
      if (i === 0) {
        const groom = docs[0].layers.find((l) => l.text === "இளமாறன்"),
          input = page.locator(`[data-wording="template-${groom.id}"]`);
        await input.fill("இளமாறன் சோதனை");
        await page.waitForFunction(() =>
          document
            .querySelector(".invitation-preview-frame")
            .textContent.includes("இளமாறன் சோதனை"),
        );
        await input.fill("இளமாறன்");
      } else {
        const qr = page.locator('[data-wording="template-p2-layer-33"]');
        assert.equal(
          await qr.inputValue(),
          "https://maps.app.goo.gl/oaoo31gSStk6qk4a8",
        );
        assert(
          (await qr.locator("..").innerText()).includes("Wedding Maps link"),
        );
      }
    }
    const missingFonts = await page.evaluate(
      async (names) => {
        await Promise.all(
          names.map((n) => document.fonts.load('40px \"' + n + '\"')),
        );
        return names.filter((n) => !document.fonts.check('40px \"' + n + '\"'));
      },
      template.fonts.map((f) => f.name),
    );
    assert.deepEqual(missingFonts, []);
    assert.deepEqual(errors, []);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    checks.push({
      width,
      pages: 2,
      components: 49,
      editableTextFields: 24,
      editableQR: 1,
      groomEditVerified: true,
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
  environment: receipt.environment,
  code: product.code,
  category: "wedding",
  price: 249,
  previewURL: origin + "/e-invitations/?design=10",
  checks,
};
await writeFile(
  resolve(root, "reports/published-verification.json"),
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report));
