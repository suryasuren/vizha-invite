import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { hostedOrigin } from "./hosted-edge-probes.mjs";

export async function hostedLogoutProbes(fixture, expectedOrigin, engineName) {
  const origin = hostedOrigin(expectedOrigin).origin;
  assert.equal(fixture.origin, origin);
  assert.equal(fixture.accounts.length, 1);
  assert.match(
    fixture.accounts[0].email,
    /^acceptance-[a-f0-9-]{36}-a@example\.invalid$/,
  );
  assert.match(fixture.itemId, /^[a-f0-9-]{36}$/);
  const engine = { chromium, firefox, webkit }[engineName];
  assert.ok(engine, "Choose a supported browser engine");
  const report = {
    origin,
    browser: engineName,
    checkedAt: new Date().toISOString(),
    status: "RUNNING",
    checks: [],
    history: [],
    scope:
      "Generated fixture only; no provider messages or payments. Cookie values stay in memory.",
  };
  const check = (name, passed) => {
    report.checks.push({ name, status: passed ? "PASS" : "FAIL" });
    assert.ok(passed, name);
  };
  const browser = await engine.launch(
    engineName === "chromium"
      ? {
          channel: "chrome",
          ignoreDefaultArgs: ["--disable-back-forward-cache"],
        }
      : {},
  );
  try {
    const context = await browser.newContext();
    context.setDefaultTimeout(20000);
    await context.addInitScript(() => {
      sessionStorage.setItem("vizha-nav-location-asked", "1");
      addEventListener("pageshow", (event) => {
        const key = "acceptance-history";
        const entries = JSON.parse(sessionStorage.getItem(key) || "[]");
        entries.push({ path: location.pathname, persisted: event.persisted });
        sessionStorage.setItem(key, JSON.stringify(entries));
      });
    });
    const account = await context.newPage();
    const call = async (path, method = "GET", body, cookie) => {
      const response = await context.request.fetch(origin + path, {
        method,
        timeout: 15000,
        headers: {
          Origin: origin,
          Accept: "application/json",
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body === undefined ? {} : { data: body }),
      });
      return { status: response.status(), body: await response.json() };
    };
    const signed = await call(
      "/api/auth/sign-in/email-otp/",
      "POST",
      fixture.accounts[0],
    );
    check("Fixture sign-in succeeds", signed.status === 200 && signed.body.ok);
    const cookie = (await context.cookies()).find((value) =>
      value.name.includes("session_token"),
    );
    check(
      "Authenticated HTTPS session cookie exists",
      cookie?.secure && cookie.httpOnly,
    );
    const profile = await call("/api/profile/", "POST", {
      name: "Acceptance Fixture",
      mobile: "9876543210",
      whatsappMobile: "9876543210",
      state: "Tamil Nadu",
    });
    check("Fixture profile saved", profile.status === 200);
    const catalogue = await call("/api/storefront/catalogue/");
    const item = {
      version: 1,
      id: fixture.itemId,
      design: catalogue.body.products[0].id,
      language: "en",
      origin: "basic",
      basic: { heading: "Acceptance fixture only" },
      updatedAt: Date.now(),
    };
    const cart = await call(`/api/cart/items/${item.id}/`, "PUT", {
      item,
      expectedUpdatedAt: null,
    });
    check(
      "Owner cart fixture saved",
      cart.status === 200 && cart.body.revision === 1,
    );
    const crossOrigin = await context.request.post(
      origin + "/api/auth/sign-out/",
      {
        timeout: 15000,
        headers: { Origin: "https://untrusted.example.invalid" },
        data: {},
      },
    );
    check("Cross-origin logout is rejected", crossOrigin.status() === 403);
    check(
      "Rejected logout leaves the owner session intact",
      (await call("/api/session/")).body.user?.email ===
        fixture.accounts[0].email,
    );
    const activeCart = await context.newPage();
    const historyPages = [];
    for (const route of ["/account/", "/cart/"]) {
      const page = await context.newPage();
      const response = await page.goto(origin + route);
      await page.locator('[data-ready="true"]').waitFor();
      await page
        .locator(
          route === "/cart/" ? "[data-cart-item]" : "[data-account-logout]",
        )
        .waitFor();
      check(
        `${route} private response forbids caching`,
        /no-store/.test(response.headers()["cache-control"] || ""),
      );
      await page.evaluate(() => {
        window.privateHistoryMarker = true;
      });
      await page.goto(origin + "/help/");
      await page.locator('[data-ready="true"]').waitFor();
      historyPages.push({ route, page });
    }
    await account.goto(origin + "/account/");
    await account.locator('[data-ready="true"]').waitFor();
    await activeCart.goto(origin + "/cart/");
    await activeCart.locator('[data-ready="true"]').waitFor();
    await activeCart.locator("[data-cart-item]").waitFor();
    await activeCart.evaluate(() => {
      window.privateActiveMarker = true;
    });
    const logoutResponse = account.waitForResponse(
      (response) =>
        response.url().endsWith("/api/auth/sign-out/") &&
        response.request().method() === "POST",
    );
    await account.locator("[data-account-logout]").click();
    const response = await logoutResponse;
    await account.waitForURL("**/login/**");
    const deletion = (await response.headersArray()).find(
      (header) =>
        header.name.toLowerCase() === "set-cookie" &&
        header.value.startsWith(cookie.name + "="),
    );
    check(
      "UI logout revokes and explicitly expires the session cookie",
      response.status() === 200 &&
        /max-age=0/i.test(deletion?.value || "") &&
        /path=\//i.test(deletion?.value || ""),
    );
    check(
      "Browser cookie jar no longer has the session",
      !(await context.cookies()).some((value) => value.name === cookie.name),
    );
    await activeCart.waitForFunction(
      () => window.privateActiveMarker === undefined,
    );
    await activeCart.locator('[data-ready="true"]').waitFor();
    check(
      "Other open cart tab discards its private document",
      (await activeCart.locator("[data-cart-item]").count()) === 0,
    );
    for (const { route, page } of historyPages) {
      await page.goBack();
      if (route === "/account/") await page.waitForURL("**/login/**");
      await page.locator('[data-ready="true"]').waitFor();
      check(
        `Back to ${route} cannot restore private content`,
        (await page
          .locator("[data-account-logout], [data-cart-item]")
          .count()) === 0 &&
          !(await page.locator("body").innerText()).includes(
            fixture.accounts[0].email,
          ),
      );
      const history = await page.evaluate(() => ({
        entries: JSON.parse(
          sessionStorage.getItem("acceptance-history") || "[]",
        ),
        retainedPrivateDocument: window.privateHistoryMarker === true,
        finalPath: location.pathname,
        cacheNotRestoredReasons:
          performance
            .getEntriesByType("navigation")[0]
            ?.notRestoredReasons?.reasons?.map((entry) => entry.reason) ?? [],
      }));
      report.history.push({ route, ...history });
      check(
        `Back to ${route} discards the authenticated document`,
        !history.retainedPrivateDocument,
      );
      await page.goForward();
      await page.locator('[data-ready="true"]').waitFor();
      check(
        `Forward after ${route} stays signed out`,
        (await call("/api/session/")).body.user === null,
      );
    }
    const revoked = cookie.name + "=" + cookie.value;
    for (const path of ["/api/cart/", "/api/orders/"]) {
      check(
        `Revoked cookie cannot read ${path}`,
        (await call(path, "GET", undefined, revoked)).status === 401,
      );
    }
    check(
      "Revoked cookie cannot modify the old cart",
      (await call(`/api/cart/items/${item.id}/`, "DELETE", undefined, revoked))
        .status === 401,
    );
    check(
      "Revoked cookie cannot change the old profile",
      (await call("/api/profile/", "POST", { name: "Rejected write" }, revoked))
        .status === 401,
    );
    check(
      "Repeated logout succeeds safely",
      (await call("/api/auth/sign-out/", "POST", {})).status === 200,
    );
    report.status = "PASS";
  } catch (error) {
    report.status = "FAIL";
    report.failure = error.name;
    // Error text may include a private URL or a submitted fixture value.
  } finally {
    await browser.close();
  }
  return report;
}
