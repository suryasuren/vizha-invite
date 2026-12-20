import assert from "node:assert/strict";
import { chromium } from "playwright";
import {
  privatePrefixes,
  publicRoutes,
  searchOrigin,
} from "../../src/lib/search-policy.js";

// Running this directly checks the development preview. The quality runner
// supplies an isolated staging URL and must retain its blanket noindex.
const staging = Boolean(process.env.AUDIT_URL);
const base = process.env.AUDIT_URL || "http://127.0.0.1:5173";
assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
const origin = searchOrigin();
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ javaScriptEnabled: false });
  const robots = await (await page.request.get(base + "/robots.txt")).text();
  if (staging) assert.match(robots, /^Disallow: \/$/m);
  else {
    assert.match(robots, /^Allow: \/$/m);
    assert.doesNotMatch(robots, /^Disallow: \/$/m);
    assert(robots.includes(`Sitemap: ${origin}/sitemap.xml`));
    for (const prefix of privatePrefixes)
      assert(robots.includes(`Disallow: ${prefix}`));
  }
  const sitemap = await (await page.request.get(base + "/sitemap.xml")).text();
  assert.deepEqual(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
    publicRoutes.map((path) => origin + path),
  );
  const titles = new Set();
  const descriptions = new Set();
  for (const path of publicRoutes) {
    const response = await page.goto(base + path, {
      waitUntil: "domcontentloaded",
    });
    assert.equal(response.status(), 200, path);
    assert.equal(
      response.headers()["x-robots-tag"],
      staging ? "noindex, nofollow" : "index, follow",
      path,
    );
    const canonical = page.locator('link[rel="canonical"]');
    assert.equal(await canonical.count(), 1, path);
    assert.equal(await canonical.getAttribute("href"), origin + path);
    const title = await page.title();
    const description = await page
      .locator('meta[name="description"]')
      .getAttribute("content");
    assert(
      title &&
        description &&
        !titles.has(title) &&
        !descriptions.has(description),
      path,
    );
    titles.add(title);
    descriptions.add(description);
    if (path === "/") {
      const data = JSON.parse(
        await page.locator('script[type="application/ld+json"]').textContent(),
      );
      assert.equal(data["@context"], "https://schema.org");
      assert.equal(data["@type"], "WebSite");
      assert.equal(data.url, origin + "/");
      assert.equal(data.publisher["@type"], "Organization");
      assert.equal(data.publisher.name, "Vizha Invites");
      assert.equal(data.publisher.url, data.url);
      assert.equal(data.publisher.logo, origin + "/assets/vizha-p7-emblem.png");
      assert(
        (await page.request.get(base + "/assets/vizha-p7-emblem.png")).ok(),
      );
    }
  }
  for (const path of [
    "/admin/login/",
    "/login/",
    "/account/",
    "/cart/",
    "/studio/",
    "/api/health/",
  ]) {
    const response = await page.request.get(base + path, { maxRedirects: 0 });
    assert.match(response.headers()["x-robots-tag"] || "", /\bnoindex\b/, path);
  }
  console.log(
    "PASS",
    staging ? "staging" : "local preview",
    "robots, sitemap, canonical URLs, titles, descriptions, JSON-LD and private routes",
  );
} finally {
  await browser.close();
}
