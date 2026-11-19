import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";

export async function hostedCookieProbes(
  fixture,
  expectedOrigin,
  engineName = "chromium",
) {
  const engine = { chromium, firefox, webkit }[engineName];
  assert(engine, "Expected a supported browser engine");
  const target = new URL(expectedOrigin);
  const origin = expectedOrigin;
  assert.equal(target.protocol, "https:");
  assert.equal(target.origin, expectedOrigin);
  assert.equal(fixture.origin, expectedOrigin);
  assert.equal(fixture.accounts.length, 1);
  assert.match(
    fixture.accounts[0].email,
    /^acceptance-[a-f0-9-]{36}-a@example\.invalid$/,
  );
  assert.match(fixture.itemId, /^[a-f0-9-]{36}$/);
  const report = {
    status: "RUNNING",
    browser: engineName,
    origin,
    checks: [],
    scope:
      "Generated fixture only; cookie values remain in memory and are never reported.",
  };
  const check = (name, value) => {
    report.checks.push({ name, status: value ? "PASS" : "FAIL" });
    assert.ok(value, name);
  };
  const browser = await engine.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    const call = (path, body, extraHeaders = {}) =>
      page.evaluate(
        async ({ path, body, extraHeaders }) => {
          const response = await fetch(path, {
            method: body === undefined ? "GET" : "POST",
            credentials: "same-origin",
            signal: AbortSignal.timeout(15000),
            cache: "no-store",
            headers: {
              Accept: "application/json",
              ...extraHeaders,
              ...(body === undefined
                ? {}
                : { "Content-Type": "application/json" }),
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          });
          return {
            status: response.status,
            body: await response.json(),
            cache: response.headers.get("cache-control"),
          };
        },
        { path, body, extraHeaders },
      );
    check(
      "Initial browser session is guest",
      (await call("/api/session/")).body.user === null,
    );
    const signed = await call(
      "/api/auth/sign-in/email-otp/",
      fixture.accounts[0],
      { "X-Forwarded-Proto": "http", "X-Forwarded-Host": "invalid.example" },
    );
    check(
      "Hosted fixture sign-in succeeds despite untrusted forwarding hints",
      signed.status === 200 && signed.body.ok === true,
    );
    check(
      "Auth response is private and contains no session token",
      /no-store/.test(signed.cache) && !Object.hasOwn(signed.body, "token"),
    );
    const sessionCookies = (await context.cookies()).filter(
      (c) =>
        c.name.includes("vizha-staging") && c.name.includes("session_token"),
    );
    check("Exactly one session cookie", sessionCookies.length === 1);
    const cookie = sessionCookies[0];
    report.cookie = {
      name: cookie.name,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
      domain: cookie.domain,
      path: cookie.path,
      lifetimeSeconds: Math.round(cookie.expires - Date.now() / 1000),
    };
    check("Session cookie is Secure", cookie.secure);
    check("Session cookie is HttpOnly", cookie.httpOnly);
    check("Session cookie is SameSite Lax", cookie.sameSite === "Lax");
    check(
      "Session cookie is host-only for the isolated staging domain",
      cookie.domain === new URL(origin).hostname &&
        !cookie.domain.startsWith("."),
    );
    check("Session cookie path is root", cookie.path === "/");
    check(
      "Session cookie has the configured seven-day lifetime",
      Math.abs(report.cookie.lifetimeSeconds - 604800) < 60,
    );
    check(
      "Page JavaScript cannot read the session cookie",
      !(await page.evaluate(() => document.cookie)).includes(cookie.name + "="),
    );
    check(
      "Browser sends cookie to authenticated session endpoint",
      (await call("/api/session/")).body.user?.email ===
        fixture.accounts[0].email,
    );
    const profile = await call("/api/profile/", {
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
    const cart = await page.evaluate(
      async ({ item }) => {
        const r = await fetch("/api/cart/items/" + item.id + "/", {
          method: "PUT",
          signal: AbortSignal.timeout(15000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item, expectedUpdatedAt: null }),
        });
        return { status: r.status, body: await r.json() };
      },
      { item },
    );
    check(
      "Fixture cart saved",
      cart.status === 200 && cart.body.revision === 1,
    );
    const responsePromise = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/auth/sign-out/") &&
        r.request().method() === "POST",
    );
    const signedOut = await call("/api/auth/sign-out/", {});
    const response = await responsePromise;
    const deletion = (await response.headersArray())
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .map((h) => h.value)
      .find((v) => v.startsWith(cookie.name + "="));
    check("Hosted sign-out succeeds", signedOut.status === 200);
    check(
      "Logout explicitly expires the same cookie",
      !!deletion && /max-age=0/i.test(deletion) && /path=\//i.test(deletion),
    );
    check(
      "Browser removes the session cookie",
      !(await context.cookies()).some((c) => c.name === cookie.name),
    );
    check(
      "Browser returns to guest state",
      (await call("/api/session/")).body.user === null,
    );
    const replay = await context.request.get(origin + "/api/session/", {
      headers: {
        Cookie: cookie.name + "=" + cookie.value,
        Accept: "application/json",
      },
    });
    check(
      "Revoked cookie replay cannot restore the session",
      replay.status() === 200 && (await replay.json()).user === null,
    );
    report.status = "PASS";
  } catch (error) {
    report.status = "FAIL";
    report.failure = error.name;
  } finally {
    await browser.close();
  }
  return report;
}
