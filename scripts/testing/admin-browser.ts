import {
  seedAdminOrders,
  signedOutcome,
  testSigningSecret,
} from "./order-fixture";
import { psdFixture } from "./psd-fixture";
import sharp from "sharp";
import { digest } from "../../src/server/admin/storage";
import nextEnv from "@next/env";
import { spawn } from "node:child_process";
import { mkdir, open, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { withIsolatedTestDatabase } from "./isolated-test-database";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { createAuthentication } from "../../src/server/auth/factory";
import { handleAuth } from "../../src/server/auth/handler";
import { templateStorage } from "../../src/server/admin/storage";

nextEnv.loadEnvConfig(process.cwd(), true);
await withIsolatedTestDatabase(async (env) => {
  const email = `admin-${randomUUID()}@example.invalid`;
  Object.assign(env, {
    STAGING_APP_ORIGIN: "http://127.0.0.1:5177",
    STAGING_ADMIN_EMAILS: email,
    STAGING_RESEND_WEBHOOK_SECRET: testSigningSecret,
    STAGING_ADMIN_STORAGE_BUCKET: "",
    VIZHA_BACKEND_TEST: "true",
    // Deterministic translations: the AI is never called by tests.
    VIZHA_TEST_TRANSLATOR: "true",
  });
  Object.assign(process.env, env);
  const config = backendConfig(),
    pool = createPool(config);
  await mkdir("performance-results/admin", { recursive: true });
  const log = await open("performance-results/admin/server.log", "w");
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--webpack",
      "--hostname",
      "127.0.0.1",
      "--port",
      "5177",
    ],
    { env, stdio: ["ignore", log.fd, log.fd], detached: true },
  );
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  const reports: object[] = [],
    errors: string[] = [];
  try {
    let ready = false;
    for (let i = 0; i < 360 && server.exitCode === null; i++) {
      try {
        if (
          (
            await fetch(`${config.origin}/admin/login/`, {
              signal: AbortSignal.timeout(60000),
            })
          ).ok
        ) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!ready)
      console.error(
        (await readFile("performance-results/admin/server.log", "utf8")).slice(
          -4000,
        ),
      );
    assert(ready, "Admin browser server ready");
    browser = await chromium.launch({ channel: "chrome" });
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        /frame|Content Security|Refused/.test(message.text())
      )
        console.error(message.text());
    });
    let otp = "";
    const authConfig = {
      ...config,
      emailAllowlist: [email],
      emailKey: "test-only",
      emailFrom: "Test <test@example.invalid>",
    };
    const auth = createAuthentication(authConfig, pool, async (data) => {
      otp = data.otp;
    });
    const captureSignIn = (target: Page) =>
      target.route(
        "**/api/auth/email-otp/send-verification-otp/",
        async (route) => {
          const req = route.request();
          const response = await handleAuth(
            new Request(req.url(), {
              method: "POST",
              headers: req.headers(),
              body: req.postData(),
            }),
            async () => ({ config: authConfig, pool, auth }),
          );
          await route.fulfill({
            status: response.status,
            headers: { "content-type": "application/json" },
            body: await response.text(),
          });
        },
      );
    await captureSignIn(page);
    const check = async (page: Page, name: string) => {
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await page.screenshot({
        path: `performance-results/admin/${name}.png`,
        fullPage: await page.evaluate(
          () => document.documentElement.scrollHeight > innerHeight,
        ),
        animations: "disabled",
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      assert(!overflow, `No horizontal overflow: ${name}`);
      const footer = page.locator(".admin-footer");
      if (name.startsWith("login-")) {
        assert.equal(await footer.count(), 0);
      } else {
        assert.equal(
          await footer.evaluate((el) => getComputedStyle(el).backgroundColor),
          "rgb(79, 28, 45)",
        );
        assert.equal(
          await footer.locator(".admin-environment").textContent(),
          "Staging",
        );
        assert(
          await footer.evaluate((el) => {
            const { top, bottom } = el.getBoundingClientRect();
            return (
              top >=
                document.querySelector("main")!.getBoundingClientRect().bottom -
                  1 &&
              Math.abs(
                bottom + scrollY - document.documentElement.scrollHeight,
              ) <= 1
            );
          }),
          `Admin footer follows content at the bottom of ${name}`,
        );
      }
      await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
      const violations = await page.evaluate(async () => {
        const result = await (
          window as unknown as {
            axe: {
              run: (options: object) => Promise<{
                violations: { id: string; impact: string; nodes: unknown[] }[];
              }>;
            };
          }
        ).axe.run({
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
        });
        return result.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.length,
        }));
      });
      reports.push({ name, overflow, violations });
      assert.deepEqual(violations, [], `Accessibility: ${name}`);
    };
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 960 });
      await page.goto(`${config.origin}/admin/login/`);
      await page.locator("[data-ready=true]").waitFor();
      assert.equal(
        await page.locator("h1").textContent(),
        "Welcome back, Admin",
      );
      assert.equal(
        await page.locator("#profile-step, #create-account").count(),
        0,
      );
      assert.equal(
        await page.locator(".login-controls").isVisible(),
        width > 800,
      );
      assert(await page.locator("#auth-form button").isDisabled());
      await check(page, `login-${width}`);
    }
    await page.goto(`${config.origin}/admin/`);
    await page.waitForURL("**/admin/login/");
    assert.equal(
      (
        await context.request.get(`${config.origin}/api/admin/templates/`)
      ).status(),
      401,
    );
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Continue with email" }).click();
    await page.getByLabel("Verification code").waitFor();
    await page
      .getByLabel("Verification code")
      .fill(otp === "000000" ? "111111" : "000000");
    await page
      .getByRole("button", { name: "Verify and continue", exact: true })
      .click();
    await page.locator("#login-error").waitFor();
    await page.getByLabel("Verification code").fill(otp);
    await page
      .getByRole("button", { name: "Verify and continue", exact: true })
      .click();
    await page.waitForURL(`${config.origin}/admin/`);
    await page
      .getByRole("heading", { name: "Your template library starts here" })
      .waitFor();
    await check(page, "empty-390");
    const orders = await context.newPage();
    orders.setDefaultTimeout(15000);
    orders.on("pageerror", (error) => errors.push(error.message));
    await orders.goto(config.origin + "/admin/");
    await orders.getByRole("link", { name: "Orders", exact: true }).click();
    await orders.getByText("No orders yet.").waitFor();
    const user = await pool.query("SELECT id FROM users WHERE email=$1", [
      email,
    ]);
    await seedAdminOrders(pool, user.rows[0].id);
    const orderRows = orders.locator("tbody tr");
    const shimmer = orders.locator("tbody .vz-skeleton-block");
    const measureOrders = () =>
      orders
        .locator(
          '[aria-label="Order results"], table, tbody tr, tbody tr:first-child td',
        )
        .evaluateAll((nodes) =>
          nodes.map((node) => [node.clientWidth, node.clientHeight]),
        );
    const loadingSizes = new Map<
      number,
      Awaited<ReturnType<typeof measureOrders>>
    >();
    const holdOrders = async (repeatOrder = false) => {
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await orders.route(
        "**/api/admin/orders/",
        async (route) => {
          await gate;
          if (!repeatOrder) return route.continue();
          const response = await route.fetch();
          const json = await response.json();
          json.orders.push(json.orders[0]);
          await route.fulfill({ response, json });
        },
        { times: 1 },
      );
      return release;
    };
    const releaseFirst = await holdOrders();
    try {
      await orders.getByRole("button", { name: "Refresh orders" }).click();
      await shimmer.first().waitFor();
      assert.equal(await orderRows.count(), 10);
      assert.equal(await shimmer.count(), 70);
      assert.equal(await orders.locator("tbody button").count(), 0);
      assert(
        await orders
          .getByRole("button", { name: "Next", exact: true })
          .isDisabled(),
      );
      const animation = () =>
        shimmer
          .first()
          .evaluate((el) => getComputedStyle(el, "::after").animationName);
      assert.equal(await animation(), "vz-shimmer");
      await orders.emulateMedia({ reducedMotion: "reduce" });
      assert.equal(await animation(), "none");
      for (const width of [1840, 390]) {
        await orders.setViewportSize({ width, height: 950 });
        await check(orders, "orders-loading-" + width);
        loadingSizes.set(width, await measureOrders());
      }
    } finally {
      releaseFirst();
      await orders.emulateMedia({ reducedMotion: "no-preference" });
    }
    await orders.getByText("1–10 of 13 orders").waitFor();
    assert.equal(await shimmer.count(), 0);
    const firstIds = await orders
      .locator("tbody td:nth-child(2)")
      .allTextContents();
    assert.equal(new Set(firstIds).size, 10);
    assert.deepEqual(await orders.locator("thead th").allTextContents(), [
      "Customer",
      "Order ID",
      "Invitation Time",
      "Invitation Code",
      "Paid Status",
      "Delivery Status",
      "Action",
    ]);
    assert.equal(await orders.locator("tbody tr").count(), 10);
    assert.equal(
      await orders
        .locator("tbody tr")
        .nth(2)
        .locator("td")
        .nth(3)
        .textContent(),
      "VZH-V-AB1234567890CDEF",
    );
    for (const width of [1840, 1440, 1024, 768, 390, 320]) {
      await orders.setViewportSize({ width, height: 950 });
      await check(orders, "orders-" + width);
      if (loadingSizes.has(width))
        assert.deepEqual(
          await measureOrders(),
          loadingSizes.get(width),
          "Loading table matches orders at " + width,
        );
      assert(
        await orders
          .locator("tbody tr")
          .evaluateAll((rows) =>
            rows.every(
              (row) =>
                row.getBoundingClientRect().height < 60 &&
                row.children.length === 7,
            ),
          ),
      );
    }
    await orders.setViewportSize({ width: 1600, height: 1000 });
    const details = orders.getByRole("button", {
      name: "View details for order_VizhaDemo200",
    });
    const dialog = orders.getByRole("dialog", { name: "Order details" });
    const firstOrder = orders.locator("tbody tr").first();
    const orderId = firstOrder.locator("td").nth(1);
    assert.equal(
      await orderId.locator("button, a, [aria-expanded]").count(),
      0,
    );
    const rowHeight = await firstOrder.evaluate(
      (row) => row.getBoundingClientRect().height,
    );
    await orderId.click();
    assert.equal(await dialog.count(), 0);
    assert.equal(await orders.locator("tbody tr").count(), 10);
    assert.equal(await orders.locator("tbody [colspan]").count(), 0);
    assert.equal(
      await firstOrder.evaluate((row) => row.getBoundingClientRect().height),
      rowHeight,
    );
    await details.click();
    await dialog.getByText("Amount paid").waitFor();
    const moreDetails = dialog.locator("summary");
    const preview = await dialog.innerText();
    assert(preview.includes("Temple Wedding Special"));
    assert(preview.includes("Silk & Gold"));
    assert(preview.includes("₹941.64"));
    assert(preview.includes("Unconfirmed"));
    assert(preview.includes("Will try again"));
    assert(
      !/pay_demo0|order_VizhaDemo|Payment breakdown|VI-01-0008|Attempts/.test(
        preview,
      ),
    );
    assert.equal(await orders.locator("tbody tr").count(), 10);
    await check(orders, "orders-details");
    await moreDetails.click();
    await dialog.getByText("Payment breakdown").waitFor();
    await dialog.getByText("pay_demo0").waitFor();
    assert((await dialog.innerText()).includes("VI-01-0008"));
    await check(orders, "orders-details-more");
    await orders.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert(
      await details.evaluate((button) => button === document.activeElement),
    );
    await orders.setViewportSize({ width: 390, height: 844 });
    const secondDetails = orders.getByRole("button", {
      name: "View details for order_VizhaDemo202",
    });
    await secondDetails.click();
    await dialog.getByText("Delivery failed").first().waitFor();
    assert(!(await dialog.innerText()).includes("pay_demo0"));
    assert(!(await dialog.innerText()).includes("pay_demo2"));
    await dialog.getByText("No real charge").waitFor();
    await dialog.getByText("Paid after refund").waitFor();
    assert((await dialog.innerText()).includes("₹814.82"));
    assert(
      await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth),
    );
    await check(orders, "orders-details-mobile");
    const information = dialog.getByRole("region", {
      name: "Order information",
    });
    await dialog.getByText("Test order", { exact: true }).waitFor();
    assert((await information.innerText()).includes("English"));
    await moreDetails.click();
    await dialog.getByText("pay_demo2").waitFor();
    assert(
      await information.evaluate(
        (node) => node.scrollWidth <= node.clientWidth,
      ),
    );
    for (const label of ["Payment breakdown", "Net paid", "Receipt"]) {
      const target = dialog.getByText(label, { exact: true });
      await target.scrollIntoViewIfNeeded();
      assert(
        await target.evaluate((node) => {
          const area = node.closest('[role="region"]')!.getBoundingClientRect();
          const bounds = node.getBoundingClientRect();
          return bounds.top >= area.top && bounds.bottom <= area.bottom;
        }),
      );
    }
    await dialog.getByRole("button", { name: "Close order details" }).click();
    await dialog.waitFor({ state: "detached" });
    assert(
      await secondDetails.evaluate(
        (button) => button === document.activeElement,
      ),
    );
    await orders.setViewportSize({ width: 1600, height: 1000 });
    for (const [id, label] of [
      [201, "Awaiting payment"],
      [203, "Payment failed"],
      [204, "Refunded in full"],
    ] as const) {
      await orders
        .getByRole("button", { name: "View details for order_VizhaDemo" + id })
        .click();
      await dialog
        .getByRole("heading", { name: id === 204 ? label : "Order total" })
        .waitFor();
      const summary = await dialog.innerText();
      assert(summary.includes(label));
      assert(!summary.includes("Amount paid"));
      await orders.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
    }
    const releaseLast = await holdOrders(true);
    try {
      await orders.getByRole("button", { name: "Next", exact: true }).click();
      await shimmer.first().waitFor();
      assert.equal(await orderRows.count(), 3);
      assert.equal(await orders.locator("tbody button").count(), 0);
    } finally {
      releaseLast();
    }
    await orders.getByText("11–13 of 13 orders").waitFor();
    const lastIds = await orders
      .locator("tbody td:nth-child(2)")
      .allTextContents();
    assert.equal(lastIds.length, 3);
    assert.equal(new Set([...firstIds, ...lastIds]).size, 13);
    const checkIndicator = async (target: Page) => {
      const indicator = target.locator(".admin-status-indicator");
      await indicator.evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((a) => a.finished));
      });
      const selected = target.locator(
        '.admin-status-tabs [aria-pressed="true"]',
      );
      const pill = await indicator.boundingBox();
      const tab = await selected.boundingBox();
      assert(pill && tab);
      for (const key of ["x", "y", "width", "height"] as const)
        assert(
          Math.abs(pill[key] - tab[key]) < 1,
          `Indicator matches selected tab ${key}`,
        );
    };
    const orderIndicator = orders.locator(".admin-status-indicator");
    await orders.getByRole("button", { name: /E-invitations/ }).click();
    assert(
      await orderIndicator.evaluate((el) =>
        el.getAnimations().some((a) => a.id === "vizha-tab-indicator"),
      ),
    );
    // Interrupt the slide and verify the final selection and results agree.
    await orders.getByRole("button", { name: /Video invites/ }).click();
    await orders.getByText("1–7 of 7 orders").waitFor();
    await checkIndicator(orders);
    await orders.getByLabel("Order date").selectOption("7");
    await orders.getByText("1–2 of 2 orders").waitFor();
    await orders.getByLabel("Payment mode").selectOption("test");
    await orders.getByText("1–1 of 1 order").waitFor();
    await orders.getByLabel("Search orders").fill("missing order");
    await orders.getByText("No orders match your filters.").waitFor();
    await orders.emulateMedia({ reducedMotion: "reduce" });
    await orders.getByRole("button", { name: "Clear filters" }).click();
    assert.equal(
      await orderIndicator.evaluate((el) => el.getAnimations().length),
      0,
    );
    await orders.getByText("1–10 of 13 orders").waitFor();
    await checkIndicator(orders);
    assert.equal(
      await orders
        .locator("tbody")
        .evaluate((el) => getComputedStyle(el).animationName),
      "none",
    );
    await orders.emulateMedia({ reducedMotion: "no-preference" });
    const searchOrders = orders.getByLabel("Search orders");
    const searches: string[] = [];
    orders.on("request", (request) => {
      if (request.url().endsWith("/api/admin/orders/"))
        searches.push(request.postDataJSON().q);
    });
    await orders.getByRole("button", { name: /^All 13/ }).click();
    await searchOrders.fill("pay");
    await searchOrders.fill("pay_retry");
    await orders.getByText("1–1 of 1 order").waitFor();
    assert.deepEqual(searches, ["pay_retry"]);
    assert.equal(await orderRows.count(), 1);
    await orders.route("**/api/admin/orders/", (route) => route.abort(), {
      times: 1,
    });
    await orders.getByRole("button", { name: "Refresh orders" }).click();
    const retryOrders = orders.getByRole("button", { name: "Try again" });
    await retryOrders.waitFor();
    assert.equal(await shimmer.count(), 0);
    await retryOrders.click();
    await orders.getByText("1–1 of 1 order").waitFor();
    const receiptEvent = signedOutcome("email.delivered");
    const response = await orders.request.post(
      config.origin + "/api/delivery/webhook/",
      {
        headers: receiptEvent.headers,
        data: receiptEvent.body,
      },
    );
    assert.equal(response.status(), 200);
    await orders.getByRole("button", { name: "Refresh orders" }).click();
    await orders.getByText("1 of 2 delivered").waitFor();
    await details.click();
    await dialog.getByText("Delivered", { exact: true }).first().waitFor();
    await check(orders, "orders-details-confirmed");
    await moreDetails.click();
    await dialog.getByText("Delivered on").waitFor();
    await orders.close();

    const inviteArt = page.locator(
      '.admin-empty img[src="/assets/hero-mandap.webp"]',
    );
    assert.equal(await inviteArt.count(), 0);
    const indicator = page.locator(".admin-status-indicator");
    const checkSelection = async () => {
      await page
        .locator('.admin-gallery[aria-busy="false"]')
        .waitFor({ state: "attached" });
      await checkIndicator(page);
    };
    // Switch rows, interrupt the slide, then return with the keyboard.
    await page.getByRole("button", { name: /^Archived/ }).click();
    assert(
      await indicator.evaluate((el) =>
        el.getAnimations().some((a) => a.id === "vizha-tab-indicator"),
      ),
    );
    await page.getByRole("button", { name: /^Drafts/ }).click();
    await checkSelection();
    await inviteArt.evaluate((img: HTMLImageElement) => img.decode());
    await check(page, "no-matching-390");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("button", { name: /^All/ }).press("Space");
    assert.equal(
      await indicator.evaluate((el) => el.getAnimations().length),
      0,
    );
    await checkSelection();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const cardGeometry = () =>
      page
        .locator(".admin-card")
        .first()
        .evaluate((card) =>
          [card, ...card.children].map((part) => ({
            width: part.clientWidth,
            height: part.clientHeight,
          })),
        );
    const placeholders = new Map<
      number,
      Awaited<ReturnType<typeof cardGeometry>>
    >();
    let releaseLoading: (() => void) | undefined;
    const loadingGate = new Promise<void>((resolve) => {
      releaseLoading = resolve;
    });
    const loadingRoute = async (route: import("playwright").Route) => {
      await loadingGate;
      await route.continue();
    };
    await page.route("**/api/admin/templates/?*", loadingRoute);
    try {
      await page.getByRole("button", { name: /^Archived/ }).click();
      await page.locator(".admin-skeleton-card").first().waitFor();
      assert.equal(
        await page
          .locator(".admin-skeleton")
          .first()
          .evaluate((el) => getComputedStyle(el, "::after").animationName),
        "vz-shimmer",
      );
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const [width, columns] of [
        [1920, 5],
        [1440, 4],
        [1280, 3],
        [768, 2],
        [390, 1],
      ]) {
        await page.setViewportSize({ width, height: 960 });
        const tops = await page
          .locator(".admin-skeleton-card:visible")
          .evaluateAll((cards) =>
            cards.map((card) => card.getBoundingClientRect().top),
          );
        assert.equal(tops.length, columns);
        assert.equal(new Set(tops).size, 1, "One row of loading cards");
        if (width >= 1440) {
          assert(
            await page.evaluate(
              () => document.documentElement.scrollHeight === innerHeight,
            ),
          );
        }
        assert.equal(
          await page
            .locator(".admin-skeleton")
            .first()
            .evaluate((el) => getComputedStyle(el, "::after").animationName),
          "none",
        );
        await check(page, `loading-${width}`);
        placeholders.set(width, await cardGeometry());
      }
    } finally {
      releaseLoading?.();
      await page.unroute("**/api/admin/templates/?*", loadingRoute);
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }
    await page
      .locator(".admin-skeleton-card")
      .first()
      .waitFor({ state: "hidden" });
    assert.equal(await page.locator(".admin-skeleton-card").count(), 0);
    await page.getByRole("button", { name: /^All/ }).click();
    await checkSelection();
    await page
      .getByRole("button", { name: "Add template", exact: true })
      .click();
    await page.getByRole("dialog").waitFor();
    assert.equal(
      await page
        .getByLabel("Template name")
        .evaluate((el) => el === document.activeElement),
      true,
    );
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 960 });
      await check(page, `modal-${width}`);
    }
    await page.keyboard.press("Escape");
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(
      await page
        .getByRole("button", { name: "Add template", exact: true })
        .evaluate((el) => el === document.activeElement),
      true,
    );
    await page
      .getByRole("button", { name: "Add template", exact: true })
      .click();
    await page.getByLabel("Template name").fill("Lotus Wedding · browser test");
    await page.getByLabel("Price (INR)").fill("249.99");
    await page
      .locator('select[name="category"]')
      .selectOption({ label: "Wedding" });
    const bytes = Buffer.alloc(40 + 1400 * 1400 * 3);
    bytes.write("8BPS");
    bytes.writeUInt16BE(1, 4);
    bytes.writeUInt16BE(3, 12);
    bytes.writeUInt32BE(1400, 14);
    bytes.writeUInt32BE(1400, 18);
    bytes.writeUInt16BE(8, 22);
    bytes.writeUInt16BE(3, 24);
    await page.locator('input[type="file"]').setInputFiles({
      name: "Lotus.psd",
      mimeType: "image/vnd.adobe.photoshop",
      buffer: bytes,
    });
    // Chunk 1 fails five times in a row: the dialog retries it by itself
    // with backoff, then hands over to the admin's Retry, which completes.
    let failures = 0;
    await page.route("**/api/admin/templates/*/chunks/1/", async (route) => {
      if (route.request().method() === "PUT" && failures < 5) {
        failures++;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            code: "UNAVAILABLE",
            error: "Temporary test interruption.",
          }),
        });
      } else await route.continue();
    });
    await page
      .getByRole("button", { name: "Save template", exact: true })
      .click();
    await page.getByText(/retrying automatically \(1 of 4\)/).waitFor();
    await page
      .getByRole("button", { name: "Retry upload" })
      .waitFor({ timeout: 60000 });
    assert.equal(failures, 5);
    await page.reload();
    await page.getByText(/To resume, choose Add template/).waitFor();
    await page
      .getByRole("button", { name: "Add template", exact: true })
      .click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "Lotus.psd",
      mimeType: "image/vnd.adobe.photoshop",
      buffer: bytes,
    });
    const resume = page.getByRole("button", { name: "Resume upload" });
    await resume.waitFor();
    assert.equal(
      await page.getByLabel("Template name").inputValue(),
      "Lotus Wedding · browser test",
    );
    let replayed = false,
      committed = false;
    await page.route("**/api/admin/templates/*/chunks/0/", async (route) => {
      if (route.request().method() === "PUT") replayed = true;
      await route.continue();
    });
    await page.route(
      "**/api/admin/templates/*/complete/",
      async (route) => {
        const response = await route.fetch({ timeout: 120000 });
        committed = response.ok();
        await route.abort("failed");
      },
      { times: 1 },
    );
    await resume.click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page
      .getByText("Lotus Wedding · browser test", { exact: true })
      .waitFor();
    assert(
      committed && !replayed,
      "Recovered a lost completion without re-uploading the first chunk",
    );
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 960 });
      await check(page, `library-${width}`);
      assert.deepEqual(
        await cardGeometry(),
        placeholders.get(width),
        `Loaded card matches its placeholder at ${width}px`,
      );
    }
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.getByLabel("Search templates").fill("not-present");
    await page
      .getByRole("heading", { name: "No matching templates" })
      .waitFor();
    await inviteArt.evaluate((img: HTMLImageElement) => img.decode());
    await check(page, "no-matching-1440");
    await page.getByRole("button", { name: "Clear filters" }).click();
    await page
      .getByText("Lotus Wedding · browser test", { exact: true })
      .waitFor();
    await page
      .getByLabel("Filter by category")
      .selectOption({ label: "Birthday" });
    await page
      .getByRole("heading", { name: "No matching templates" })
      .waitFor();
    await page.getByRole("button", { name: "Clear filters" }).click();
    // The row's secondary actions sit in a keyboard-operable menu.
    const more = page.getByRole("button", {
      name: "More actions for Lotus Wedding · browser test",
      exact: true,
    });
    await more.focus();
    await page.keyboard.press("ArrowDown");
    await page.getByRole("menu").waitFor();
    await page.waitForFunction(
      () => document.activeElement?.textContent === "Download PSD",
    );
    await check(page, "menu-1440");
    await page.keyboard.press("Escape");
    await page.getByRole("menu").waitFor({ state: "hidden" });
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.getAttribute("aria-haspopup"),
      ),
      "menu",
    );
    const downloading = page.waitForEvent("download");
    await more.click();
    await page.getByRole("menuitem", { name: "Download PSD" }).click();
    const download = await downloading;
    const local = await download.path();
    assert(local);
    assert.deepEqual(await readFile(local), bytes);
    assert.match(download.suggestedFilename(), /^VI-01-\d{4}\.psd$/);
    const data = await (
      await context.request.get(`${config.origin}/api/admin/templates/`)
    ).json();
    assert.equal(data.templates.length, 1);
    const uploadId = data.templates[0].id;
    const artwork = await sharp({
      create: { width: 600, height: 900, channels: 4, background: "#f5ead7" },
    })
      .webp()
      .toBuffer();
    const hash = digest(artwork),
      storage = templateStorage(config);
    await storage.putDerived(uploadId, hash, artwork);
    storage.close();
    const asset = {
      url: `/assets/admin-templates/${uploadId}/${hash}.webp`,
      sha256: hash,
      bytes: artwork.length,
      mimeType: "image/webp",
      uploadId,
      storageScope: storage.scope,
    };
    const editor = createPool(config, true);
    try {
      const known = (
        await editor.query(
          "SELECT id FROM products WHERE status='active' AND legacy_design_id IS NOT NULL LIMIT 1",
        )
      ).rows[0];
      const document = {
        version: 1,
        design: 1,
        name: "Fixture",
        language: "en",
        width: 600,
        height: 900,
        background: "#f5ead7",
        fonts: [],
        pages: [],
        layers: [
          {
            id: "art",
            type: "image",
            src: asset.url,
            x: 0,
            y: 0,
            w: 600,
            h: 900,
          },
          {
            id: "wording",
            type: "text",
            text: "Together with our families",
            x: 50,
            y: 120,
            w: 500,
            h: 60,
            size: 28,
            font: "Manrope",
            color: "#771b38",
          },
        ],
      };
      const revision = "browser-" + randomUUID();
      await editor.query(
        "INSERT INTO product_template_revisions(product_id,revision,document,assets,source_archive) VALUES($1,$2,$3,$4,$5)",
        [
          known.id,
          revision,
          JSON.stringify(document),
          JSON.stringify({ [hash]: asset }),
          JSON.stringify({ sourceSha256: digest(bytes) }),
        ],
      );
      await editor.query(
        "UPDATE products SET metadata=metadata||jsonb_build_object('templateRevision',$2::text),preview_image=$3 WHERE id=$1",
        [known.id, revision, asset.url],
      );
    } finally {
      await editor.end();
    }
    assert.equal(
      (
        await context.request.post(
          `${config.origin}/api/admin/templates/${uploadId}/prepare/`,
          { headers: { Origin: "https://attacker.invalid" } },
        )
      ).status(),
      403,
    );
    await page
      .getByRole("button", { name: "Prepare template", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Review & publish", exact: true })
      .waitFor({ timeout: 90000 });
    // Check delegation against the same prepared template in an independent session.
    const team = await context.newPage();
    team.setDefaultTimeout(15000);
    team.on("pageerror", (error) => errors.push(error.message));
    await team.setViewportSize({ width: 390, height: 900 });
    await team.goto(config.origin + "/admin/");
    await team.locator("article.admin-card").first().waitFor();
    const navigation = team.getByRole("navigation", {
      name: "Admin navigation",
    });
    let pendingHeight = 0;
    let videoHeight = 0;
    await team.route(
      "**/admin/web-invite-templates/**",
      async (route) => {
        await team.locator(".vz-route-progress").waitFor({ state: "attached" });
        pendingHeight = await team.evaluate(
          () => document.documentElement.scrollHeight,
        );
        await route.continue();
      },
      { times: 1 },
    );
    for (const [title, slug, width] of [
      ["Video Template", "video-templates", 1440],
      ["Web Invite Template", "web-invite-templates", 390],
    ] as const) {
      await team.setViewportSize({ width, height: 900 });
      if (slug === "web-invite-templates") {
        await team.getByText("No video templates yet").waitFor();
        videoHeight = await team.evaluate(
          () => document.documentElement.scrollHeight,
        );
      }
      await navigation.getByRole("link", { name: title, exact: true }).click();
      await team.waitForURL(config.origin + `/admin/${slug}/`);
      await team.getByRole("heading", { name: title, exact: true }).waitFor();
      await team.waitForLoadState("networkidle");
      assert.equal(
        await navigation.locator('[aria-current="page"]').textContent(),
        title,
      );
      await check(team, `${slug}-${width}`);
    }
    assert.equal(
      pendingHeight,
      videoHeight,
      "Navigation preserves the video library height",
    );
    // The video upload library can scroll on mobile. Use the short Web Invite
    // placeholder to check the viewport-height invariant while Orders loads.
    assert.equal(
      await team.evaluate(() => document.documentElement.scrollHeight),
      900,
    );
    pendingHeight = 0;
    await team.route(
      "**/admin/orders/**",
      async (route) => {
        await team.locator(".vz-route-progress").waitFor({ state: "attached" });
        pendingHeight = await team.evaluate(
          () => document.documentElement.scrollHeight,
        );
        await route.continue();
      },
      { times: 1 },
    );
    await navigation.getByRole("link", { name: "Orders", exact: true }).click();
    await team.waitForURL(config.origin + "/admin/orders/");
    assert.equal(
      pendingHeight,
      900,
      "Navigation does not add scrolling to a short module",
    );
    const shortcuts = team.getByRole("navigation", {
      name: "Admin quick links",
    });
    await shortcuts.getByRole("link", { name: "Payment Reviews" }).click();
    await team
      .getByRole("heading", { name: "Payment reviews · Test mode" })
      .waitFor();
    await shortcuts.getByRole("link", { name: "Role Management" }).click();
    await team.waitForURL(config.origin + "/admin/roles/");
    await team.waitForLoadState("networkidle");
    await team.getByRole("button", { name: "Invite member" }).click();
    await check(team, "roles-invite-390");
    const invited = "template-reviewer@example.invalid";
    await team.getByLabel("Email address").fill(invited);
    await team.getByRole("button", { name: "Grant access" }).click();
    await team.getByText(invited, { exact: true }).waitFor();
    await team.getByText(/No email sent/).waitFor();
    for (const width of [320, 768, 1440]) {
      await team.setViewportSize({ width, height: 900 });
      await check(team, `roles-${width}`);
    }
    const colleague = await browser.newContext();
    const member = await colleague.newPage();
    member.setDefaultTimeout(15000);
    member.on("pageerror", (error) => errors.push(error.message));
    await captureSignIn(member);
    assert(!authConfig.emailAllowlist.includes(invited));
    await member.goto(config.origin + "/admin/login/");
    await member.locator("[data-ready=true]").waitFor();
    await member.getByLabel("Email address").fill(invited);
    await member.getByRole("button", { name: "Continue with email" }).click();
    await member.getByLabel("Verification code").waitFor();
    await member.getByLabel("Verification code").fill(otp);
    await member
      .getByRole("button", { name: "Verify and continue", exact: true })
      .click();
    await member.waitForURL(config.origin + "/admin/");
    await member.goto(config.origin + "/admin/orders/");
    await member.waitForURL(config.origin + "/admin/");
    assert.equal(
      await member.getByRole("link", { name: "Orders", exact: true }).count(),
      0,
    );
    await member.goto(config.origin + "/admin/roles/");
    await member.waitForURL(config.origin + "/admin/");
    await member.locator("article.admin-card").first().waitFor();
    assert.deepEqual(
      await member
        .locator(".admin-footer a")
        .evaluateAll((links) => links.map((link) => link.getAttribute("href"))),
      ["/admin/", "/e-invitations/", "/"],
    );
    assert.equal(
      await member.getByRole("link", { name: "Role Management" }).count(),
      0,
    );
    assert.equal(
      await member
        .locator(".admin-card button, .admin-page-header button")
        .count(),
      0,
    );
    const rights = team.locator(".admin-team-row").filter({ hasText: invited });
    for (const [key, label] of [
      ["review", "Review template"],
      ["publish", "Preview & publish"],
      ["upload", "Add template"],
    ] as const) {
      await team.bringToFront();
      await team.waitForLoadState("networkidle");
      await rights.getByRole("button", { name: "Edit access" }).click();
      await team.getByRole("dialog", { name: "Edit access" }).waitFor();
      for (const name of ["upload", "review", "publish"])
        await team.locator(`input[name="${name}"]`).setChecked(name === key);
      await team.getByRole("button", { name: "Save changes" }).click();
      await rights
        .locator(".admin-rights")
        .getByText(new RegExp("^" + key + "$", "i"))
        .waitFor();
      await member.bringToFront();
      await member.reload();
      await member.getByRole("button", { name: label, exact: true }).waitFor();
      if (key === "upload") continue;
      await member.getByRole("button", { name: label, exact: true }).click();
      await member
        .frameLocator("iframe")
        .getByText("Together with our families")
        .waitFor();
      assert.equal(
        await member
          .getByRole("button", { name: "Publish invitation" })
          .count(),
        key === "publish" ? 1 : 0,
      );
      if (key === "publish")
        assert.equal(
          await member.getByRole("button", { name: /Translate/ }).count(),
          0,
        );
      else
        await member.getByRole("button", { name: /Translate all/ }).waitFor();
      await member.keyboard.press("Escape");
    }
    await rights.getByRole("button", { name: /More actions/ }).click();
    await team.getByRole("menuitem", { name: "Remove access" }).click();
    await team.getByRole("button", { name: "Remove access" }).click();
    await rights.waitFor({ state: "hidden" });
    assert.equal(
      (
        await colleague.request.get(config.origin + "/api/admin/templates/")
      ).status(),
      403,
    );
    await member.reload();
    await member.waitForURL(config.origin + "/admin/login/");
    await colleague.close();
    await team.close();
    await page
      .getByRole("button", { name: "Review & publish", exact: true })
      .click();
    const previewResponse = await context.request.get(
      `${config.origin}/api/admin/templates/${uploadId}/preview/`,
    );
    assert.equal(previewResponse.status(), 200);
    assert.match(
      previewResponse.headers()["content-security-policy"],
      /frame-ancestors 'self'/,
    );
    assert.equal(previewResponse.headers()["x-frame-options"], "SAMEORIGIN");
    await page
      .frameLocator("iframe")
      .getByText("Together with our families")
      .waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Publish invitation", exact: true })
        .isDisabled(),
      true,
    );
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 960 });
      await check(page, `review-${width}`);
    }
    // Languages: translate in the background, review, approve one.
    await page.setViewportSize({ width: 1440, height: 960 });
    await page
      .getByRole("button", { name: "Translate all 5 languages", exact: true })
      .click();
    const hindiTab = page.getByRole("tab", { name: /Hindi/ });
    await hindiTab.getByText("Ready to approve").waitFor({ timeout: 60000 });
    await hindiTab.click();
    await page.getByText("Fitting text…").waitFor({ state: "detached" });
    const wording = page.getByRole("textbox", { name: /^Hindi wording for / });
    await wording.fill("निमंत्रण 5");
    await page.getByText("Numbers differ").waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Approve Hindi", exact: true })
        .isDisabled(),
      true,
    );
    await wording.fill("निमंत्रण");
    await page.getByText("Numbers differ").waitFor({ state: "detached" });
    await page.getByText("Fitting text…").waitFor({ state: "detached" });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 960 });
      await check(page, `languages-${width}`);
    }
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.getByLabel(/I have read every line and both previews/).check();
    await page
      .getByRole("button", { name: "Approve Hindi", exact: true })
      .click();
    await page.getByText(/Hindi is approved/).waitFor({ timeout: 60000 });
    await page.getByText(new RegExp(`approved by ${email}`)).waitFor();
    await page.getByRole("tab", { name: /English/ }).click();
    await page.getByText(/in English, Hindi\./).waitFor();
    await page
      .getByLabel("I have checked the preview and it is ready for customers.")
      .check();
    await page
      .getByRole("button", { name: "Publish invitation", exact: true })
      .click();
    await page.locator(".admin-status", { hasText: "Published" }).waitFor();
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 960 });
      await check(page, `published-library-${width}`);
    }
    const snapshot = await page.evaluate(async () => {
      const html = document.documentElement.cloneNode(true) as HTMLElement;
      html.querySelectorAll("script,link").forEach((node) => node.remove());
      const style = document.createElement("style");
      style.textContent = [...document.styleSheets]
        .flatMap((sheet) => {
          try {
            return [...sheet.cssRules].map((rule) => rule.cssText);
          } catch {
            return [];
          }
        })
        .join("\n");
      html.querySelector("head")!.append(style);
      for (const image of html.querySelectorAll("img")) {
        const original = [...document.images].find(
          (item) => item.getAttribute("src") === image.getAttribute("src"),
        );
        if (original) {
          const blob = await (await fetch(original.src)).blob();
          image.src = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsDataURL(blob);
          });
        }
      }
      return "<!doctype html>" + html.outerHTML;
    });
    let portable = snapshot;
    for (const path of new Set(
      [
        ...snapshot.matchAll(
          /url\(["']?(\/assets\/fonts\/[a-zA-Z0-9_.-]+\.woff2)/g,
        ),
      ].map((match) => match[1]),
    )) {
      const bytes = await readFile("public" + path);
      portable = portable.replaceAll(
        path,
        "data:font/woff2;base64," + bytes.toString("base64"),
      );
    }
    await writeFile(
      "performance-results/admin/library-snapshot.html",
      portable,
    );
    const catalogue = await (
      await context.request.get(
        `${config.origin}/api/catalogue/?category=wedding`,
      )
    ).json();
    assert(
      catalogue.products.some(
        (p: { code: string; unitAmount: number }) =>
          p.code === data.templates[0].code && p.unitAmount === 24999,
      ),
    );
    assert.equal(
      (await context.request.get(`${config.origin}${asset.url}`)).status(),
      200,
    );
    const storefront = await (
      await context.request.get(
        `${config.origin}/api/storefront/catalogue/?summary=true`,
      )
    ).json();
    const listed = storefront.products.find(
      (p: { code: string }) => p.code === data.templates[0].code,
    );
    assert.deepEqual(listed.languages, ["en", "hi"]);
    assert.match(listed.images.hi, /^\/assets\/admin-templates\/.+\.webp$/);
    const guest = await browser.newContext();
    assert.equal(
      (await guest.request.get(`${config.origin}${listed.images.hi}`)).status(),
      200,
    );
    assert.equal(
      (await guest.request.get(`${config.origin}${asset.url}`)).status(),
      200,
    );
    assert.equal(
      (
        await guest.request.get(
          `${config.origin}/api/admin/templates/${uploadId}/preview/`,
        )
      ).status(),
      401,
    );
    await guest.close();
    await page
      .getByRole("link", { name: "View in catalogue", exact: true })
      .click();
    await page.waitForURL("**/e-invitations/?occasion=wedding");
    await page.getByRole("tab", { name: /Wedding/ }).waitFor();
    await page.waitForFunction(() =>
      document
        .querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent?.includes("Wedding"),
    );
    await page.goto(`${config.origin}/admin/`);
    await page.locator(".admin-status", { hasText: "Published" }).waitFor();
    const mutation = await context.request.post(
      `${config.origin}/api/admin/templates/`,
      { headers: { Origin: "https://attacker.invalid" }, data: {} },
    );
    assert.equal(mutation.status(), 403);
    for (const width of [320, 1920]) {
      await page.setViewportSize({ width, height: 960 });
      await check(page, `library-${width}`);
    }
    // Archive and restore the published template from the list.
    await page.setViewportSize({ width: 1440, height: 960 });
    const published = data.templates[0];
    const inStorefront = async () =>
      (
        await (
          await context.request.get(
            `${config.origin}/api/storefront/catalogue/?summary=true`,
          )
        ).json()
      ).products.some((p: { code: string }) => p.code === published.code);
    const staleCancel = await context.request.delete(
      `${config.origin}/api/admin/templates/${uploadId}/`,
      { headers: { Origin: config.origin } },
    );
    assert.equal(staleCancel.status(), 409);
    const removal = await context.request.delete(
      `${config.origin}/api/admin/templates/${uploadId}/draft/`,
      { headers: { Origin: config.origin } },
    );
    assert.equal(removal.status(), 409, "A published template is not deleted");
    await page
      .getByRole("button", {
        name: `More actions for ${published.name}`,
        exact: true,
      })
      .click();
    await page
      .getByRole("menuitem", { name: "Remove from catalogue", exact: true })
      .click();
    await page.getByRole("dialog").waitFor();
    await check(page, "confirm-archive-1440");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(await inStorefront(), true, "Cancel keeps it listed");
    await page
      .getByRole("button", {
        name: `More actions for ${published.name}`,
        exact: true,
      })
      .click();
    await page
      .getByRole("menuitem", { name: "Remove from catalogue", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Remove from catalogue", exact: true })
      .click();
    await page.locator(".admin-status", { hasText: "Archived" }).waitFor();
    await page.getByRole("button", { name: /^Published/ }).click();
    await page
      .getByRole("heading", { name: "No matching templates" })
      .waitFor();
    await page.getByRole("button", { name: /^Archived/ }).click();
    await page.locator(".admin-status", { hasText: "Archived" }).waitFor();
    await checkSelection();
    await check(page, "archived-1440");
    assert.equal(await inStorefront(), false, "Archived is not listed");
    await page.getByRole("button", { name: "Restore", exact: true }).click();
    await page
      .getByRole("heading", { name: "No matching templates" })
      .waitFor();
    await page.getByRole("button", { name: /^All/ }).click();
    await page.locator(".admin-status", { hasText: "Published" }).waitFor();
    assert.equal(await inStorefront(), true, "Restored is listed again");

    // A saved template that was never published can be deleted.
    const draftId = randomUUID(),
      draftName = "Delete me · browser test",
      draft = psdFixture();
    const write = { headers: { Origin: config.origin } };
    const base = `${config.origin}/api/admin/templates/`;
    for (const [url, method, body] of [
      [
        base,
        "post",
        {
          id: draftId,
          name: draftName,
          price: "10.00",
          categoryId: data.categories[0].id,
          filename: "delete-me.psd",
          bytes: draft.length,
          sha256: digest(draft),
        },
      ],
      [
        `${base}${draftId}/chunks/0/`,
        "put",
        { base64: draft.toString("base64"), sha256: digest(draft) },
      ],
      [`${base}${draftId}/complete/`, "post", {}],
    ] as const) {
      const response = await context.request[method](url, {
        ...write,
        data: body,
      });
      assert(response.ok(), `${method} ${url}: ${response.status()}`);
    }
    const lateCancel = await context.request.delete(
      `${base}${draftId}/`,
      write,
    );
    assert.equal(
      lateCancel.status(),
      409,
      "Cancel must never delete a private draft",
    );
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await page
      .getByRole("button", {
        name: `More actions for ${draftName}`,
        exact: true,
      })
      .click();
    await page
      .getByRole("menuitem", { name: "Delete template", exact: true })
      .click();
    await page.getByRole("dialog").waitFor();
    await page
      .getByRole("button", { name: "Delete template", exact: true })
      .click();
    await page.getByText(`${draftName} was deleted.`).waitFor();
    assert.equal(
      await page
        .getByRole("button", {
          name: `More actions for ${draftName}`,
          exact: true,
        })
        .count(),
      0,
    );
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL("**/admin/login/");
    assert.equal(
      (
        await context.request.get(`${config.origin}/api/admin/templates/`)
      ).status(),
      401,
    );
    assert.deepEqual(errors, []);
    await writeFile(
      "performance-results/admin/browser-results.json",
      JSON.stringify(
        {
          status: "PASS",
          checks: reports,
          errors,
          flows: [
            "OTP login and wrong code",
            "guest denial",
            "owner grants, restricted actions, role edits and open-session revocation",
            "modal focus/Escape",
            "automatic retries and resume after refresh",
            "lost completion response and stale cancellation",
            "12-chunk PSD integrity",
            "search/category filters",
            "private download bytes",
            "prepare editable preview and publish",
            "background translation, line checks, approval and language publishing",
            "category, price and public artwork",
            "preview authentication and publication origin",
            "archive, restore and delete",
            "cross-origin denial",
            "logout revocation",
          ],
        },
        null,
        2,
      ),
    );
    console.log(
      "Admin browser checks passed: login, upload retry, language review and publishing, private download, responsive views and accessibility.",
    );
  } finally {
    await browser?.close();
    if (server.pid) process.kill(-server.pid, "SIGTERM");
    await log.close();
    const storage = templateStorage(config);
    const uploads = await pool.query("SELECT id FROM admin_template_uploads");
    for (const row of uploads.rows) await storage.remove(row.id);
    storage.close();
    await pool.end();
  }
});
