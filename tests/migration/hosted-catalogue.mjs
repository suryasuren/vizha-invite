import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { hostedOrigin } from "../../scripts/backend/hosted-edge-probes.mjs";
import { probeHostedCatalogue } from "../../scripts/backend/hosted-catalogue-probes.mjs";
import { responseSchemas } from "../../src/server/api/contracts.js";

const origin = hostedOrigin(process.argv[2]);
const report = {
  status: "RUNNING",
  origin,
  checkedAt: new Date().toISOString(),
  checks: [],
};
const check = (name, passed) => {
  report.checks.push({ name, status: passed ? "PASS" : "FAIL" });
  assert(passed, name);
};
let browser;
try {
  const api = await probeHostedCatalogue(origin);
  check("Hosted catalogue API acceptance", api.status === "PASS");
  report.api = api;
  const products = [];
  for (let page = 1; ; page++) {
    assert(page <= 100, "Unexpected catalogue pagination");
    const response = await fetch(
      new URL(`/api/storefront/catalogue/?page=${page}`, origin),
      { signal: AbortSignal.timeout(15000) },
    );
    assert.equal(response.status, 200);
    const body = responseSchemas.storefront.parse(await response.json());
    products.push(...body.products);
    if (!body.hasMore) break;
  }
  check(
    "Hosted product identities are unique",
    products.length > 0 &&
      new Set(products.map((p) => p.id)).size === products.length,
  );
  const productById = new Map(products.map((p) => [p.id, p]));
  const celebrations = new Set([
    "birthday",
    "ear-piercing",
    "housewarming",
    "naming",
    "baby-shower",
    "manjal-neerattu-vizha",
  ]);
  browser = await chromium.launch({ headless: true });
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.name));
    try {
      await page.goto(new URL("/e-invitations/", origin).href);
      await page.locator("[data-ready=true]").waitFor();
      const ids = () =>
        page
          .locator("#product-grid .ec-card[data-product]")
          .evaluateAll((cards) =>
            cards.map((card) => Number(card.dataset.product)),
          );
      let all;
      for (const filter of ["all", "wedding", "engagement", "celebrations"]) {
        await page.locator(`[data-filter="${filter}"]`).click();
        const expected = products
          .filter(
            (p) =>
              filter === "all" ||
              (filter === "celebrations"
                ? p.categories.some((c) => celebrations.has(c))
                : p.categories.includes(filter)),
          )
          .map((p) => p.id);
        await page.waitForFunction(
          (count) =>
            document.querySelectorAll("#product-grid .ec-card[data-product]")
              .length === count,
          expected.length,
        );
        const actual = await ids();
        check(
          `${viewport.width}: ${filter} contains exactly the matching hosted products`,
          JSON.stringify([...actual].sort()) ===
            JSON.stringify([...expected].sort()),
        );
        const prices = actual.map((id) => productById.get(id).price);
        check(
          `${viewport.width}: ${filter} preserves descending price order`,
          prices.every((price, i) => !i || prices[i - 1] >= price),
        );
        check(
          `${viewport.width}: selected tab is announced`,
          (await page
            .locator(`[data-filter="${filter}"]`)
            .getAttribute("aria-selected")) === "true",
        );
        if (filter === "all") all = actual;
      }
      await page.locator('[data-filter="all"]').click();
      await page.reload();
      await page.locator("[data-ready=true]").waitFor();
      check(
        `${viewport.width}: default order is deterministic after reload`,
        JSON.stringify(await ids()) === JSON.stringify(all),
      );
      await page.keyboard.press("Control+k");
      const search = page.locator("#invitation-search");
      await search.waitFor({ state: "visible" });
      await search.fill(products[0].name.toLocaleUpperCase());
      await page
        .locator(`.sx-results [data-preview="${products[0].id}"]`)
        .waitFor();
      check(
        `${viewport.width}: product-name search is case insensitive`,
        (await page
          .locator(`.sx-results [data-preview="${products[0].id}"]`)
          .count()) === 1,
      );
      await search.fill("zzzz-acceptance-no-match-<script>");
      await page.locator(".sx-empty").waitFor();
      check(
        `${viewport.width}: unmatched search has an accessible empty state`,
        (await page.locator("#sx-status").textContent()) === "0 designs",
      );
      check(
        `${viewport.width}: search input is rendered as text`,
        (await page.locator(".sx-body script").count()) === 0,
      );
      await search.fill("all");
      await page.waitForFunction(
        (count) =>
          document.querySelector("#sx-status")?.textContent ===
          `${count} design${count === 1 ? "" : "s"}`,
        products.length,
      );
      while (await page.locator("[data-search-more]").count())
        await page.locator("[data-search-more]").click();
      check(
        `${viewport.width}: search can expose the full catalogue`,
        (await page.locator(".sx-results > li").count()) === products.length,
      );
      await page.keyboard.press("Escape");
      check(
        `${viewport.width}: closing search preserves catalogue`,
        JSON.stringify(await ids()) === JSON.stringify(all),
      );
      check(
        `${viewport.width}: no uncaught browser errors`,
        errors.length === 0,
      );
    } finally {
      await context.close();
    }
  }
  report.status = "PASS";
} catch (error) {
  report.status = "FAIL";
  report.failure = error.name;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await mkdir("performance-results/b33", { recursive: true });
  await writeFile(
    "performance-results/b33/hosted-catalogue-browser.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report));
}
