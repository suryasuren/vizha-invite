import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { authenticateTestContext, seedTestCart } from "../helpers/test-auth.ts";

const base = process.env.AUDIT_URL;
assert(base && new URL(base).hostname === "127.0.0.1");
await mkdir("performance-results", { recursive: true });
const results = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    for (const transport of ["messaging", "storage"]) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      });
      try {
        await context.addInitScript((mode) => {
          sessionStorage.setItem("vizha-nav-location-asked", "1");
          if (mode === "storage") window.BroadcastChannel = undefined;
        }, transport);
        await authenticateTestContext(context, base);
        const item = await seedTestCart(context, base);
        const errors = [];
        const pages = await Promise.all([
          context.newPage(),
          context.newPage(),
          context.newPage(),
        ]);
        const [account, cart, studio] = pages;
        for (const page of pages) {
          page.setDefaultTimeout(20000);
          page.on("pageerror", (error) => errors.push(error.message));
        }
        await Promise.all([
          account.goto(`${base}/account/`),
          cart.goto(`${base}/cart/`),
          studio.goto(`${base}/studio/?design=1&language=ta&edit=${item.id}`),
        ]);
        await Promise.all(
          pages.map((page) => page.locator("[data-ready=true]").waitFor()),
        );
        await cart.locator("[data-cart-item]").waitFor();
        await studio.locator("#canvas-wrap .studio-card").waitFor();
        await studio.locator('[data-tab="layers"]').click();
        await studio.locator('button[data-select="p1-layer-14"]').click();
        await studio
          .locator('textarea[data-prop="text"]')
          .fill("Private unsaved customer wording");
        await studio.waitForFunction(() =>
          document
            .querySelector("#canvas-wrap")
            ?.textContent.includes("Private unsaved customer wording"),
        );
        for (const page of [cart, studio])
          await page.evaluate(() => {
            window.previousPrivateDocument = true;
          });
        const dialogs = [];
        studio.on("dialog", async (dialog) => {
          dialogs.push(dialog.type());
          await dialog.dismiss();
        });
        await account.locator("[data-account-logout]").click();
        await account.waitForURL("**/login/**");
        for (const page of [cart, studio]) {
          await page.waitForFunction(
            () => window.previousPrivateDocument === undefined,
          );
          await page.locator("[data-ready=true]").waitFor();
          assert.equal(
            await page
              .getByText("Private unsaved customer wording", { exact: true })
              .count(),
            0,
          );
        }
        assert.equal(await cart.locator("[data-cart-item]").count(), 0);
        assert.equal(
          (await (await context.request.get(`${base}/api/session/`)).json())
            .user,
          null,
        );
        assert.deepEqual(
          dialogs,
          [],
          "sign-out invalidation must release unsaved-change guards",
        );
        assert.deepEqual(errors, []);
        results.push({ browser: name, transport, status: "PASS" });
      } catch (error) {
        results.push({
          browser: name,
          transport,
          status: "FAIL",
          error: error.stack,
        });
      } finally {
        await context.close();
        await writeFile(
          "performance-results/session-sync.json",
          JSON.stringify(results, null, 2),
        );
        console.log(results.at(-1));
      }
    }
  } finally {
    await browser.close();
  }
}
if (results.some((row) => row.status !== "PASS")) process.exitCode = 1;
