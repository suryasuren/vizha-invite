import { seedTestCatalogue } from "./seed-test-catalogue";
import nextEnv from "@next/env";
import { responseSchemas } from "../../src/server/api/contracts.js";
import { readFile, mkdir, open } from "node:fs/promises";
import { spawn } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { createAuthentication } from "../../src/server/auth/factory";
import { handleAuth } from "../../src/server/auth/handler";
import { commerceHooks } from "../../src/server/commerce/orders";
import { withIsolatedTestDatabase } from "./isolated-test-database";
nextEnv.loadEnvConfig(process.cwd(), true);
if (process.env.APP_ENV && process.env.APP_ENV !== "staging")
  throw Error("Browser tests are staging-only.");
await withIsolatedTestDatabase(async (env) => {
  Object.assign(process.env, env);
  process.env.STAGING_APP_ORIGIN = "http://127.0.0.1:5176";
  process.env.VIZHA_BACKEND_TEST = "true";
  process.env.APP_ENV = "staging";
  // Provider calls are intercepted below; browser tests never inherit payment credentials.
  Object.assign(process.env, {
    RAZORPAY_MODE: "test",
    RAZORPAY_KEY_ID: "rzp_test_browserfixture",
    RAZORPAY_KEY_SECRET: "browser-fixture-no-provider-access",
    PAYMENT_DATA_KEY: randomBytes(32).toString("hex"),
    PAYMENT_STORE: "local",
  });
  await seedTestCatalogue();
  async function fixtureAssets(context: import("playwright").BrowserContext) {
    await context.route(
      "**/assets/invitations/invitation-0001/*",
      async (route) => {
        const name = new URL(route.request().url()).pathname.split("/").pop()!;
        if (!/^[\w.-]+$/.test(name)) return route.abort();
        await route.fulfill({
          body: await readFile(`tests/fixtures/invitation-legacy/${name}`),
          contentType: name.endsWith("woff2") ? "font/woff2" : "image/webp",
        });
      },
    );
  }
  const base = backendConfig();
  const pool = createPool(base);
  await mkdir("performance-results/backend", { recursive: true });
  const log = await open("performance-results/backend/dev-server.log", "w");
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      ...(process.env.VIZHA_BROWSER_PRODUCTION === "true"
        ? ["start"]
        : ["dev", "--webpack"]),
      "--hostname",
      "127.0.0.1",
      "--port",
      "5176",
    ],
    {
      env: { ...process.env },
      stdio: ["ignore", log.fd, log.fd],
      detached: true,
    },
  );
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 90; i++) {
      try {
        const r = await fetch(`${base.origin}/api/health/`);
        if (r.ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (!ready)
      throw Error("Isolated browser test server did not become ready.");
    browser = await chromium.launch({ channel: "chrome" });
    for (const width of [1440, 390]) {
      // This isolated database is shared by sequential test runs, never by the app.
      await pool.query("DELETE FROM request_limits");
      const email = `browser-${randomUUID()}@example.com`;
      let otp = "";
      const config = {
        ...base,
        emailAllowlist: [email],
        emailKey: "mock-provider",
        emailFrom: "Test <test@example.com>",
      };
      const auth = createAuthentication(config, pool, async (value) => {
        otp = value.otp;
      });
      const page = await browser.newPage({
        viewport: { width, height: 1000 },
        reducedMotion: width === 390 ? "reduce" : "no-preference",
      });
      await fixtureAssets(page.context());
      const errors: string[] = [];
      page.on("pageerror", (e) => {
        errors.push(e.message);
        console.error("Browser runtime error:", e.message);
      });
      for (const design of ["1101", "invalid", "0", "-1", "2147483648"]) {
        await page.goto(`${base.origin}/studio/?design=${design}&language=ta`);
        await page
          .getByRole("heading", { name: "We couldn’t open this design" })
          .waitFor();
        await page.evaluate(async () => {
          window.dispatchEvent(new Event("resize"));
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
        });
        assert.deepEqual(errors, []);
        assert.equal(
          await page.locator("#save-status").innerText(),
          "Design unavailable",
        );
        assert.equal(await page.locator("#preview-button").isDisabled(), true);
        assert.equal(
          await page.locator("#add-to-cart-button").isDisabled(),
          true,
        );
      }
      await page
        .getByRole("link", { name: "Back to invitations", exact: true })
        .click();
      await page.waitForURL(`${base.origin}/e-invitations/`);
      await page.route(
        "**/api/auth/email-otp/send-verification-otp/",
        async (route) => {
          // Exercise the actual send handler with a captured provider. No product backdoor or real email.
          const req = route.request();
          const response = await handleAuth(
            new Request(req.url(), {
              method: "POST",
              headers: req.headers(),
              body: req.postData(),
            }),
            async () => ({ config, pool, auth }),
          );
          await route.fulfill({
            status: response.status,
            headers: { "content-type": "application/json" },
            body: await response.text(),
          });
        },
      );
      // Alias redirects are development-only; built Staging uses its configured origin.
      const navigationOrigin =
        process.env.VIZHA_BROWSER_PRODUCTION === "true"
          ? base.origin
          : base.origin.replace("127.0.0.1", "localhost");
      await page.goto(`${navigationOrigin}/account/`);
      await page.waitForURL("**/login/**");
      assert.equal(new URL(page.url()).origin, base.origin);
      assert.equal(new URL(page.url()).searchParams.get("next"), "/account/");
      const aliasAttempt = await page.request.post(
        `${base.origin.replace("127.0.0.1", "localhost")}/api/auth/email-otp/send-verification-otp/`,
        {
          headers: { Origin: base.origin.replace("127.0.0.1", "localhost") },
          data: { email },
          maxRedirects: 0,
        },
      );
      assert.equal(aliasAttempt.status(), 403);
      assert.equal(aliasAttempt.headers().location, undefined);
      await page.locator("[data-ready=true]").waitFor();
      assert.equal(await page.locator("#google-signin").isDisabled(), true);
      await page.locator("#email").fill(email);
      await page.locator("#auth-form [type=submit]").click();
      await page.locator("#verification-step").waitFor();
      assert.match(otp, /^\d{6}$/);
      await page
        .locator("#verification-code")
        .fill(otp === "000000" ? "111111" : "000000");
      await page.locator("#code-form [type=submit]").click();
      await page.locator("#login-error").waitFor();
      assert.equal(await page.locator("#profile-step").isVisible(), false);
      await page.locator("#verification-code").fill(otp);
      await page.locator("#code-form [type=submit]").click();
      await page.locator("#profile-step").waitFor();
      // Reloading a verified but incomplete account must resume onboarding.
      await page.reload();
      await page.locator("[data-ready=true]").waitFor();
      assert.equal(await page.locator("#profile-step").count(), 1);
      await page.locator("#profile-step").waitFor();
      assert.equal(await page.locator("#profile-email").inputValue(), email);
      assert.equal(
        await page.locator("#profile-email").getAttribute("readonly"),
        "",
      );
      await page.locator("#profile-name").fill("Staging Customer");
      await page.locator("#profile-mobile").fill("9876543210");
      await page.locator("#profile-state").selectOption("Tamil Nadu");
      await page.screenshot({
        path: `performance-results/backend/onboarding-${width}.png`,
        fullPage: true,
      });
      await page.locator("#profile-form [type=submit]").click();
      await page.locator("#complete-step").waitFor();
      await page.waitForURL(`${base.origin}/account/`);
      await page.locator("[data-ready=true]").waitFor();
      const session = await (
        await page.request.get(`${base.origin}/api/session/`)
      ).json();
      assert(session.user);
      assert.equal(session.needsOnboarding, false);
      const cookies = await page.context().cookies();
      assert(
        cookies.some(
          (c) =>
            c.name.includes("session_token") &&
            c.httpOnly &&
            c.sameSite === "Lax",
        ),
      );
      await page.goto(`${base.origin}/e-invitations/`);
      await page.locator("[data-ready=true]").waitFor();
      await page.locator('[data-preview="1"]').first().click();
      await page.locator("[data-personalize]").first().click();
      const personalizedText = `Saved celebration ${width}`;
      await page.locator("[data-wording]").first().fill(personalizedText);
      const personalizedDetails = `Saved details ${width}`;
      await page.locator('[data-invitation-page="1"]').click();
      await page.locator("[data-wording]").first().fill(personalizedDetails);
      await page.locator('[data-invitation-page="0"]').click();
      await page.route("**/api/cart/items/**", (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Cart test: save unavailable" }),
        }),
      );
      await page.locator("[data-quick-add]").click();
      await page
        .locator("#personalization-status")
        .filter({ hasText: "Cart test: save unavailable" })
        .waitFor();
      assert.equal(
        (await (await page.request.get(`${base.origin}/api/cart/`)).json())
          .items.length,
        0,
      );
      assert.notEqual(
        await page.locator("[data-quick-add]").getAttribute("data-cart-state"),
        "saved",
      );
      await page.unroute("**/api/cart/items/**");
      await page.locator("[data-quick-add]").click();
      await page.waitForFunction(async () => {
        const r = await fetch("/api/cart/");
        return r.ok && (await r.json()).items.length === 1;
      });
      await page.goto(`${base.origin}/cart/`);
      await page.locator("[data-ready=true]").waitFor();
      await page
        .locator("[data-cart-item]")
        .waitFor()
        .catch(async (error) => {
          await page.screenshot({
            path: `performance-results/backend/cart-failure-${width}.png`,
            fullPage: true,
          });
          console.error(
            "Cart failure:",
            await page.locator("body").innerText(),
          );
          throw error;
        });
      assert.match(await page.locator("[data-cart-item]").innerText(), /Silk/);
      const storedCart = await (
        await page.request.get(`${base.origin}/api/cart/`)
      ).json();
      assert(
        JSON.stringify(storedCart.items[0].basic).includes(personalizedText),
      );
      const staleCheckoutPayload = {
        items: [{ ...storedCart.items[0], updatedAt: 1 }],
        details: { phone: "+919876543210", country: "IN", state: "Tamil Nadu" },
        coupon: null,
      };
      const staleCheckout = await page.request.post(
        `${base.origin}/api/payments/orders/`,
        {
          headers: { Origin: base.origin },
          data: staleCheckoutPayload,
        },
      );
      assert.equal(staleCheckout.status(), 409);
      assert.equal((await staleCheckout.json()).code, "CART_CONFLICT");
      const throttledCheckout = await page.request.post(
        `${base.origin}/api/payments/orders/`,
        { headers: { Origin: base.origin }, data: staleCheckoutPayload },
      );
      assert.equal(throttledCheckout.status(), 429);
      assert(Number(throttledCheckout.headers()["retry-after"]) > 0);
      const previewTrigger = page.locator(
        `[data-cart-preview="${storedCart.items[0].id}"]`,
      );
      await previewTrigger.focus();
      await page.keyboard.press("Enter");
      await page.locator('#cart-preview-stage[aria-busy="false"]').waitFor();
      assert.match(
        (await page.locator("#cart-preview-art").textContent()) || "",
        new RegExp(personalizedText),
      );
      assert.equal(await page.locator("[data-cart-preview-page]").count(), 2);
      await page.locator("#content-dialog").screenshot({
        path: `performance-results/backend/cart-preview-cover-${width}.png`,
      });
      assert.equal(
        await page
          .locator(".dialog-close")
          .evaluate((el) => el === document.activeElement),
        true,
      );
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      assert.equal(
        await page
          .locator('[data-cart-preview-page="1"]')
          .evaluate((el) => el === document.activeElement),
        true,
      );
      await page.keyboard.press("Enter");
      await page.locator('#cart-preview-stage[aria-busy="false"]').waitFor();
      assert.match(
        (await page.locator("#cart-preview-art").textContent()) || "",
        new RegExp(personalizedDetails),
      );
      await page.locator("#content-dialog").screenshot({
        path: `performance-results/backend/cart-preview-details-${width}.png`,
      });
      await page.keyboard.press("Escape");
      assert.equal(
        await previewTrigger.evaluate((el) => el === document.activeElement),
        true,
      );
      await page.locator(".cart-designs").screenshot({
        path: `performance-results/backend/cart-preview-badge-${width}.png`,
      });
      // Failed fresh reads show an error instead of presenting a stale saved version.
      await page.route("**/api/cart/", (route) =>
        route.fulfill({
          status: 503,
          json: { error: "Preview test: cart unavailable" },
        }),
      );
      await previewTrigger.click();
      await page
        .locator("#cart-preview-message")
        .filter({ hasText: "Preview test: cart unavailable" })
        .waitFor();
      assert.equal(await page.locator("#cart-preview-art").textContent(), "");
      await page.unroute("**/api/cart/");
      await page.locator("#cart-preview-retry").click();
      await page.locator('#cart-preview-stage[aria-busy="false"]').waitFor();
      assert.match(
        (await page.locator("#cart-preview-art").textContent()) || "",
        new RegExp(personalizedText),
      );
      await page.keyboard.press("Escape");
      assert.deepEqual(
        (await (await page.request.get(`${base.origin}/api/cart/`)).json())
          .items,
        storedCart.items,
      );
      // An old browser-wide order must not contaminate account checkout recovery.
      await page.evaluate(() =>
        localStorage.setItem(
          "vizha-razorpay-order-v1",
          "order_legacy_other_account",
        ),
      );
      await page.reload();
      await page.locator("[data-ready=true]").waitFor();
      const paymentConfig = await (
        await page.request.get(`${base.origin}/api/payments/config/`)
      ).json();
      assert.equal(paymentConfig.pendingOrderId, null);
      assert(
        !(await page.locator("#cart-payment-status").innerText()).includes(
          "legacy_other_account",
        ),
      );
      // A single Pay button validates details and opens the provider directly.
      assert.equal(
        await page.locator(".cart-review, #cart-reviewed").count(),
        0,
      );
      await page.locator("#cart-pay:not([disabled])").waitFor();
      await page.locator("#cart-pay").click();
      await page.locator("#cart-details-dialog").waitFor({ state: "visible" });
      await page.locator("#cart-name").fill("Checkout test customer");
      await page.locator("#cart-email").fill(email);
      await page.locator("#cart-phone").fill("9876543210");
      await page.locator("#cart-country").selectOption("IN");
      await page.locator("#cart-state").selectOption("Tamil Nadu");
      await page.locator("#cart-save-details").click();
      await page.locator("#cart-details-dialog").waitFor({ state: "hidden" });
      assert.equal(await page.locator("#cart-payment-status").innerText(), "");
      await page.locator(".cart-summary").screenshot({
        path: `performance-results/backend/single-pay-${width}.png`,
      });
      // Mock only the provider boundary: no Razorpay order is created or charged.
      let orderRequests = 0;
      let providerAmount = 29382;
      await page.route("**/api/payments/orders/", async (route) => {
        orderRequests++;
        const body = route.request().postDataJSON();
        assert.equal(body.items.length, 1);
        assert.equal(body.expectedTotal, 29382);
        await route.fulfill({
          json: responseSchemas.paymentOrder.parse({
            orderId: "order_checkout_fixture",
            keyId: "rzp_test_fixture",
            amount: providerAmount,
            currency: "INR",
            status: "created",
            mode: "test",
            totals: {
              subtotal: Math.round(providerAmount / 1.18),
              discount: 0,
              tax: providerAmount - Math.round(providerAmount / 1.18),
              total: providerAmount,
            },
            prefill: {
              name: "Checkout test customer",
              email,
              contact: "+919876543210",
            },
          }),
        });
      });
      await page.evaluate(`window.Razorpay = class {
      constructor(options) { window.checkoutOptions = options; }
      on() {} close() {} open() { window.checkoutOpened = (window.checkoutOpened || 0) + 1; }
    }`);
      // Record rendered frames across hover, disabled/loading, retry and completion.
      // A shared primary hover rule previously removed the gold background.
      await page.evaluate(`window.paymentFrames = []; window.paymentFrameId = requestAnimationFrame(function sample() {
      const button = document.querySelector('#cart-pay');
      const style = getComputedStyle(button);
      window.paymentFrames.push({
        background: style.backgroundColor, image: style.backgroundImage,
        opacity: style.opacity, height: button.getBoundingClientRect().height,
        busy: button.getAttribute('aria-busy'), label: button.innerText
      });
      window.paymentFrameId = requestAnimationFrame(sample);
    });`);
      let releaseCart!: () => void;
      const refreshGate = new Promise<void>((resolve) => {
        releaseCart = resolve;
      });
      await page.route("**/api/cart/", async (route) => {
        await refreshGate;
        await route.continue();
      });
      await page.locator("#cart-pay").click();
      assert.equal(
        await page.locator("#cart-pay").getAttribute("aria-busy"),
        "true",
      );
      assert.equal(await page.locator("#cart-pay").isDisabled(), true);
      await page.locator("#cart-pay").dispatchEvent("click");
      assert.equal(orderRequests, 0);
      releaseCart();
      await page.waitForFunction(
        () => Reflect.get(window, "checkoutOpened") === 1,
      );
      await page.unroute("**/api/cart/");
      assert.equal(orderRequests, 1);
      assert.equal(
        await page.evaluate(
          () => Reflect.get(window, "checkoutOptions").order_id,
        ),
        "order_checkout_fixture",
      );
      assert.equal(await page.locator("#cart-pay").isDisabled(), true);
      await page.evaluate(() =>
        Reflect.get(window, "checkoutOptions").modal.ondismiss(),
      );
      assert.equal(await page.locator("#cart-pay").isEnabled(), true);
      // A new price must not silently open checkout at an unexpected amount.
      providerAmount = 30000;
      await page.locator("#cart-pay").click();
      await page.waitForFunction(() =>
        document
          .querySelector("#cart-payment-status")
          ?.textContent?.includes("server total has changed"),
      );
      assert.match(await page.locator("#cart-pay").innerText(), /300.00/);
      assert.equal(
        await page.evaluate(() => Reflect.get(window, "checkoutOpened")),
        1,
      );
      providerAmount = 29382;
      await page.locator("#cart-pay").click();
      await page.waitForFunction(() =>
        document
          .querySelector("#cart-payment-status")
          ?.textContent?.includes("Your cart total has changed"),
      );
      assert.equal(orderRequests, 2);
      await page.locator("#cart-pay").click();
      await page.waitForFunction(
        () => Reflect.get(window, "checkoutOpened") === 2,
      );
      // Verification failure must block another payment until reconciliation.
      await page.route("**/api/payments/verify/", (route) =>
        route.fulfill({
          status: 503,
          json: { error: "Confirmation temporarily unavailable." },
        }),
      );
      await page.evaluate(() =>
        Reflect.get(window, "checkoutOptions").handler({
          razorpay_order_id: "order_checkout_fixture",
          razorpay_payment_id: "pay_fixture",
          razorpay_signature: "fixture",
        }),
      );
      assert.match(
        await page.locator("#cart-payment-status").innerText(),
        /do not pay again/,
      );
      assert.equal(await page.locator("#cart-pay").isDisabled(), true);
      await page.route("**/api/payments/status/", (route) =>
        route.fulfill({
          json: responseSchemas.paymentStatus.parse({
            status: "paid",
            mode: "test",
            paymentId: "pay_fixture",
            orderId: "order_checkout_fixture",
          }),
        }),
      );
      await page.locator("#cart-check-payment").click();
      await page.waitForFunction(() =>
        document
          .querySelector("#cart-payment-status")
          ?.textContent?.includes("Test payment confirmed"),
      );
      await page.waitForFunction(
        () =>
          document.querySelector("#cart-pay")?.getAttribute("aria-busy") ===
            "false" &&
          document
            .querySelector("#cart-pay-label")
            ?.textContent?.includes("Payment complete"),
      );
      assert.equal(await page.locator("#cart-pay").isDisabled(), true);
      await page.locator("#cart-pay").hover({ force: true });
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await page.locator(".cart-summary").screenshot({
        path: `performance-results/backend/payment-complete-${width}.png`,
      });
      const paymentFrames = await page.evaluate(() => {
        cancelAnimationFrame(Reflect.get(window, "paymentFrameId"));
        return Reflect.get(window, "paymentFrames");
      });
      assert(paymentFrames.length > 0);
      assert(
        paymentFrames.some((frame: { busy: string }) => frame.busy === "true"),
      );
      assert(
        paymentFrames.some((frame: { label: string }) =>
          frame.label.includes("Payment complete"),
        ),
      );
      for (const frame of paymentFrames) {
        assert.equal(
          frame.background,
          "rgb(234, 192, 128)",
          "Payment surface flashed another colour",
        );
        assert.match(
          frame.image,
          /^linear-gradient/,
          "Gold gradient disappeared during transition",
        );
        assert.equal(
          frame.opacity,
          "1",
          "Payment label faded while loading/completed",
        );
        assert(
          Math.abs(frame.height - paymentFrames[0].height) < 0.5,
          "Payment button changed height",
        );
      }
      // Simulate the post-reconciliation cart response. Database removal and
      // snapshot protection are exercised by the PostgreSQL commerce tests.
      await page.route("**/api/cart/", (route) =>
        route.fulfill({
          json: { ...storedCart, revision: storedCart.revision + 1, items: [] },
        }),
      );
      await page.locator("#cart-check-payment").click();
      await page
        .getByRole("heading", { name: "Payment successful." })
        .waitFor();
      assert.equal(await page.locator("[data-cart-item]").count(), 0);
      assert.equal(
        await page.locator(".cart-action [data-cart-count]").isVisible(),
        false,
      );
      assert.equal(
        await page
          .getByRole("link", { name: "View your orders" })
          .getAttribute("href"),
        "/account/#orders",
      );
      await page.screenshot({
        path: `performance-results/backend/paid-cart-empty-${width}.png`,
        fullPage: true,
      });
      await page.unroute("**/api/cart/");
      await page.unroute("**/api/payments/orders/");
      await page.unroute("**/api/payments/verify/");
      await page.unroute("**/api/payments/status/");
      assert.equal(
        await page.evaluate(() =>
          localStorage.getItem("vizha-razorpay-order-v1"),
        ),
        "order_legacy_other_account",
      );
      const savedItemId = storedCart.items[0].id;
      const extraId = randomUUID();
      const extra = await page.request.put(
        `${base.origin}/api/cart/items/${extraId}/`,
        {
          headers: { Origin: base.origin },
          data: {
            item: { ...storedCart.items[0], id: extraId },
            expectedUpdatedAt: null,
          },
        },
      );
      assert.equal(extra.status(), 200);
      await page.reload();
      await page.locator("[data-ready=true]").waitFor();
      assert.equal(await page.locator("[data-cart-item]").count(), 2);
      await page.locator(`[data-cart-remove="${extraId}"]`).click();
      await page.waitForFunction(
        () => document.querySelectorAll("[data-cart-item]").length === 1,
      );
      assert.equal(
        (await (await page.request.get(`${base.origin}/api/cart/`)).json())
          .items[0].id,
        savedItemId,
      );
      // A fresh browser context receives only the login cookie: no localStorage,
      // sessionStorage, IndexedDB, editor cache or working draft is copied.
      const otherContext = await browser.newContext({
        storageState: { cookies: await page.context().cookies(), origins: [] },
        viewport: { width, height: 1000 },
      });
      await fixtureAssets(otherContext);
      const otherPage = await otherContext.newPage();
      await otherPage.goto(`${base.origin}/cart/`);
      await otherPage.locator("[data-ready=true]").waitFor();
      assert.equal(await otherPage.locator("[data-cart-item]").count(), 1);
      await otherPage.locator(`[data-cart-edit="${savedItemId}"]`).click();
      assert.equal(
        await otherPage.locator("[data-wording]").first().inputValue(),
        personalizedText,
      );
      const studioId = randomUUID();
      const studioCreated = await otherPage.request.put(
        `${base.origin}/api/cart/items/${studioId}/`,
        {
          headers: { Origin: base.origin },
          data: {
            item: { ...storedCart.items[0], id: studioId },
            expectedUpdatedAt: null,
          },
        },
      );
      assert.equal(studioCreated.status(), 200);
      await otherPage.goto(`${base.origin}/cart/`);
      await otherPage.locator("[data-ready=true]").waitFor();
      await otherPage.locator(`[data-cart-edit="${studioId}"]`).click();
      const studioText = `${personalizedText} Studio`;
      await otherPage.locator("[data-wording]").first().fill(studioText);
      await otherPage.locator("[data-advanced]").click();
      await otherPage.waitForURL("**/studio/**");
      await otherPage.locator("#workspace[aria-busy=false]").waitFor();
      await otherPage.locator("#add-to-cart-button").click();
      await otherPage.waitForURL(`${base.origin}/cart/`);
      await otherPage.locator("[data-ready=true]").waitFor();
      const studioSaved = (
        await (await otherPage.request.get(`${base.origin}/api/cart/`)).json()
      ).items.find((item: { id: string }) => item.id === studioId);
      assert.equal(studioSaved.origin, "studio");
      assert.equal(studioSaved.document.pages.length, 1);
      assert(JSON.stringify(studioSaved.document).includes(studioText));
      await otherPage.locator(`[data-cart-preview="${studioId}"]`).click();
      await otherPage
        .locator('#cart-preview-stage[aria-busy="false"]')
        .waitFor();
      assert.match(
        (await otherPage.locator("#cart-preview-art").textContent()) || "",
        new RegExp(studioText),
      );
      await otherPage.keyboard.press("Escape");
      await otherContext.close();
      const restoredContext = await browser.newContext({
        storageState: { cookies: await page.context().cookies(), origins: [] },
        viewport: { width, height: 1000 },
      });
      await fixtureAssets(restoredContext);
      const restoredPage = await restoredContext.newPage();
      await restoredPage.goto(`${base.origin}/cart/`);
      await restoredPage.locator("[data-ready=true]").waitFor();
      await restoredPage.locator(`[data-cart-edit="${studioId}"]`).click();
      await restoredPage.waitForURL("**/studio/**");
      await restoredPage.locator("#workspace[aria-busy=false]").waitFor();
      assert.equal(
        await restoredPage.locator("#add-to-cart-button").isDisabled(),
        false,
      );
      assert(
        (await restoredPage.locator("#canvas-wrap").innerText()).includes(
          studioText,
        ),
      );
      await restoredContext.close();
      const removedStudio = await page.request.delete(
        `${base.origin}/api/cart/items/${studioId}/`,
        {
          headers: { Origin: base.origin },
          data: { expectedUpdatedAt: studioSaved.updatedAt },
        },
      );
      assert.equal(removedStudio.status(), 200);
      assert.equal(
        await page.evaluate(() =>
          Object.keys(localStorage).some((key) =>
            /^vizha-(cloud-cart|cart-v1|cart-sync|cart-owner)/.test(key),
          ),
        ),
        false,
      );
      const id = randomUUID().replaceAll("-", "");
      const record = {
        userId: session.user.id,
        orderId: `order_${id}`,
        receipt: `browser_${id}`,
        mode: "test",
        currency: "INR",
        totals: { subtotal: 24900, discount: 0, tax: 4482, total: 29382 },
        details: { email },
        items: [{ id: randomUUID(), design: 1, name: "Staging invitation" }],
      };
      const hooks = commerceHooks(pool);
      await hooks.onOrder(record);
      await hooks.onReconciled(record, {
        status: "paid",
        payment: {
          id: `pay_${id}`,
          amount: 29382,
          currency: "INR",
          method: "upi",
          status: "captured",
        },
      });
      await page.goto(`${base.origin}/account/#orders`);
      await page.locator("[data-ready=true]").waitFor();
      await page.locator(".account-order-card").waitFor();
      assert.match(
        await page.locator(".account-order-card").innerText(),
        new RegExp(`pay_${id}`),
      );
      await page.screenshot({
        path: `performance-results/backend/history-${width}.png`,
        fullPage: true,
      });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        ),
        false,
      );
      await page.locator('[data-view="overview"]').click();
      await page.locator(".account-recent-order").waitFor();
      assert.match(
        await page.locator(".account-recent-order").innerText(),
        /Staging invitation/,
      );
      assert.match(
        await page.locator(".account-recent-order").innerText(),
        /293.82/,
      );
      await page.locator('[data-view="settings"]').click();
      await page.locator("#panel-settings").waitFor();
      assert.equal(
        await page.locator("#page-title").innerText(),
        "Profile & preferences",
      );
      assert(
        (await page.locator(".account-details").innerText()).includes(email),
      );
      await page.locator("#preferred-language").selectOption("ta");
      await page.locator('#preference-form [type="submit"]').click();
      assert.match(
        await page.locator("#preference-status").innerText(),
        /saved in this browser/,
      );
      await page.locator("[data-account-logout]").click();
      await page.waitForURL(`${base.origin}/login/`);
      assert.equal(
        (await page.request.get(`${base.origin}/api/orders/`)).status(),
        401,
      );
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      await pool.query("DELETE FROM request_limits");
      await page.locator("[data-ready=true]").waitFor();
      await page.locator("#email").fill(email);
      await page.locator("#auth-form [type=submit]").click();
      await page.locator("#verification-step").waitFor();
      await page.locator("#verification-code").fill(otp);
      await page.locator("#code-form [type=submit]").click();
      await page.locator("#complete-step").waitFor();
      assert.equal(await page.locator("#profile-step").isVisible(), false);
      await page.waitForURL(`${base.origin}/`);
      await page.locator("[data-ready=true]").waitFor();
      const profileLink = page.locator(".account-action");
      assert.equal(await profileLink.getAttribute("href"), "/account/");
      // Desktop and mobile must use the current session when opening the profile.
      if (width === 390) {
        await page.getByRole("button", { name: "Open navigation" }).click();
        await page
          .locator("#menu-dialog")
          .getByRole("link", { name: "Your account" })
          .click();
      } else {
        await profileLink.click();
      }
      await page.waitForURL(`${base.origin}/account/`);
      await page.locator("[data-account-logout]").first().waitFor();
      assert.equal(await page.locator("#auth-form").count(), 0);
      await page.goto(`${base.origin}/login/`);
      await page.waitForURL(`${base.origin}/account/`);
      await page.goto(`${base.origin}/login/?next=/cart/`);
      await page.waitForURL(`${base.origin}/cart/`);
      await page.locator("[data-ready=true]").waitFor();
      assert.equal(await page.locator("[data-cart-item]").count(), 1);
      await page.locator(`[data-cart-edit="${savedItemId}"]`).click();
      assert.equal(
        await page.locator("[data-wording]").first().inputValue(),
        personalizedText,
      );
      await page.goto(`${base.origin}/login/?next=https://example.com`);
      await page.waitForURL(`${base.origin}/account/`);
      assert.deepEqual(errors, []);
      await page.close();
      console.log(
        `PASS ${width}: OTP, onboarding resume, database cart, fresh-device personalization, removal, logout/login restoration, history, profile navigation, single-click checkout, duplicate-click protection, price changes, payment reconciliation, stable gold button states, and saved cart previews`,
      );
    }
  } finally {
    await browser?.close();
    await pool.end();
    if (server.pid) {
      try {
        process.kill(-server.pid, "SIGTERM");
      } catch {}
    }
    await log.close();
  }
}, "browser");
