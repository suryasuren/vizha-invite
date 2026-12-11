import assert from "node:assert/strict";
import { generatedTestDatabase } from "../../scripts/testing/isolated-test-database.ts";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { authenticateTestContext, seedTestCart } from "../helpers/test-auth.ts";

const origin = process.env.AUDIT_URL;
assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
assert.equal(new URL(origin).hostname, "127.0.0.1");
assert(
  generatedTestDatabase(
    process.env.STAGING_DATABASE_URL,
    process.env.STAGING_DATABASE_ID,
  ),
);
const browser = await chromium.launch({ channel: "chrome" });
const owner = await browser.newContext();
const other = await browser.newContext();
const results = [];
await mkdir("performance-results", { recursive: true });
await writeFile(
  "performance-results/security-http.json",
  JSON.stringify({ status: "INCOMPLETE" }),
);
async function check(name, action) {
  try {
    await action();
    results.push({ name, status: "PASS" });
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
  }
}
const headers = { Origin: origin };
const cart = async (context) => {
  const response = await context.request.get(`${origin}/api/cart/`);
  assert.equal(response.status(), 200);
  return response.json();
};
try {
  await check(
    "image optimization accepts public artwork and rejects internal, external and query-bearing sources",
    async () => {
      const optimize = (source) =>
        owner.request.get(
          `${origin}/_next/image?${new URLSearchParams({ url: source, w: "640", q: "75" })}`,
        );
      const valid = await optimize(
        "/assets/vow-and-bloom/silk-and-temple.webp",
      );
      assert.equal(valid.status(), 200);
      assert.match(valid.headers()["content-type"], /^image\//);
      for (const source of [
        "/api/session/",
        "/api/cart/",
        "/assets/../api/session/",
        "/assets/vow-and-bloom/silk-and-temple.webp?token=untrusted",
        "http://127.0.0.1:55432/",
        "http://169.254.169.254/latest/meta-data/",
        "https://example.invalid/image.webp",
        "//127.0.0.1/api/session/",
      ]) {
        const response = await optimize(source);
        assert.equal(response.status(), 400, source);
      }
    },
  );
  await authenticateTestContext(owner, origin);
  await authenticateTestContext(other, origin);
  const item = await seedTestCart(owner, origin);
  await check(
    "a second authenticated account cannot read or delete the owner's cart item",
    async () => {
      assert.deepEqual((await cart(other)).items, []);
      const before = await cart(owner);
      const response = await other.request.delete(
        `${origin}/api/cart/items/${item.id}/`,
        { headers, data: { expectedUpdatedAt: item.updatedAt } },
      );
      assert.equal(response.status(), 200);
      assert.deepEqual((await response.json()).items, []);
      assert.deepEqual(await cart(owner), before);
    },
  );
  await check(
    "missing, foreign and cross-site origins cannot mutate an authenticated cart",
    async () => {
      const before = await cart(owner);
      for (const forged of [
        {},
        { Origin: "https://untrusted.invalid" },
        { Origin: origin, "Sec-Fetch-Site": "cross-site" },
      ]) {
        const response = await owner.request.delete(
          `${origin}/api/cart/items/${item.id}/`,
          { headers: forged, data: { expectedUpdatedAt: item.updatedAt } },
        );
        assert.equal(response.status(), 403);
        assert.match(response.headers()["cache-control"], /no-store/);
        assert.equal(
          response.headers()["access-control-allow-origin"],
          undefined,
        );
      }
      assert.deepEqual(await cart(owner), before);
    },
  );
  await check(
    "stored HTML and malformed bytes are rejected without changing the profile",
    async () => {
      const before = await (
        await owner.request.get(`${origin}/api/session/`)
      ).json();
      const profile = {
        name: '<img src=x onerror="alert(1)">',
        mobile: "9876543210",
        whatsappMobile: "9876543210",
        state: "Tamil Nadu",
      };
      for (const data of [
        JSON.stringify(profile),
        Buffer.from([0x7b, 0x22, 0xff, 0x22, 0x7d]),
        '{"name":',
      ]) {
        const response = await owner.request.post(`${origin}/api/profile/`, {
          headers: { ...headers, "Content-Type": "application/json" },
          data,
        });
        assert.equal(response.status(), 400);
        assert(
          !/at .*\.(ts|js):\d|postgresql:\/\//.test(await response.text()),
        );
      }
      assert.deepEqual(
        await (await owner.request.get(`${origin}/api/session/`)).json(),
        before,
      );
    },
  );
  await check(
    "private files and source directories are unavailable through HTTP",
    async () => {
      for (const path of [
        "/.env.local",
        "/.git/config",
        "/.local/staging/local-test-environment.json",
        "/src/server/environment.ts",
        "/package.json",
      ]) {
        const response = await owner.request.get(origin + path);
        assert.equal(response.status(), 404, path);
        assert(
          !/STAGING_DATABASE_URL=|BEGIN PRIVATE KEY|\[remote "origin"\]/.test(
            await response.text(),
          ),
        );
      }
    },
  );
  await check(
    "SQL-shaped and duplicate pagination queries fail safely while health remains ready",
    async () => {
      for (const path of [
        "/api/catalogue/?page=1%27%20OR%201=1--",
        "/api/catalogue/?page=1&page=2",
        "/api/orders/?page=-1",
      ]) {
        const response = await owner.request.get(origin + path);
        assert.equal(response.status(), 400);
        assert.equal(response.headers()["x-content-type-options"], "nosniff");
        assert.match(response.headers()["x-request-id"], /^[a-f0-9-]{36}$/);
      }
      assert.equal(
        (await owner.request.get(`${origin}/api/health/`)).status(),
        200,
      );
      assert.equal((await cart(owner)).items[0].id, item.id);
    },
  );
  await check(
    "persisted photo metadata cannot inject attributes or break the editor",
    async () => {
      const page = await owner.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem(
          "vizha-studio-uploads-v1",
          JSON.stringify([
            {
              src: 'data:image/png;base64,AA==" onerror="window.galleryInjected=true',
              name: "malformed photo",
              w: 100,
              h: 100,
            },
            { src: "data:image/png;base64,AA==", name: {}, w: 100, h: 100 },
          ]),
        );
      });
      try {
        await page.goto(`${origin}/studio/?design=1&language=ta`);
        await page.locator("[data-ready=true]").waitFor();
        assert.equal(
          await page.locator("#upload-gallery [onerror]").count(),
          0,
        );
        assert.equal(
          await page.locator("#upload-gallery .upload-tile").count(),
          0,
        );
        assert.equal(
          await page.evaluate(() => window.galleryInjected),
          undefined,
        );
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    },
  );
} finally {
  await owner.close();
  await other.close();
  await browser.close();
  await writeFile(
    "performance-results/security-http.json",
    JSON.stringify(
      {
        scope:
          "targeted dynamic security probes against the isolated production build",
        status:
          results.length === 7 && results.every((row) => row.status === "PASS")
            ? "PASS"
            : "FAIL",
        results,
      },
      null,
      2,
    ),
  );
}
console.log(results);
if (results.length !== 7 || results.some((row) => row.status !== "PASS"))
  process.exitCode = 1;
