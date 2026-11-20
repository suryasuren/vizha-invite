import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.AUDIT_URL;
assert(base);
const origin = new URL(base);
assert.equal(origin.origin, base);
assert(
  (origin.protocol === "http:" && origin.hostname === "127.0.0.1") ||
    base === "https://vizha-readiness-1a7b6313.netlify.app",
  "Only local tests and the approved isolated staging site are allowed",
);
await mkdir("performance-results", { recursive: true });
const results = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() =>
      sessionStorage.setItem("vizha-nav-location-asked", "1"),
    );
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(`${base}/help/`);
    await page.locator("[data-ready=true]").waitFor();
    const policy = response.headers()["content-security-policy"];
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
    assert(nonce);
    assert(
      !policy
        .split(";")
        .find((part) => part.includes("script-src"))
        .includes("unsafe-inline"),
    );
    assert.equal(
      await page.evaluate(
        () => document.querySelector("script[src][nonce]").nonce,
      ),
      nonce,
    );
    // Parser-inserted scripts exercise normal CSP enforcement; DevTools evaluate
    // can bypass script checks and is not an XSS test.
    const probe = await page.context().newPage();
    await probe.route(`${base}/__csp_probe__/`, (route) =>
      route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "text/html",
          "Content-Security-Policy": policy,
          "Cache-Control": "no-store",
        },
        body: `<!doctype html><html><body><script nonce="${nonce}">window.trustedNonceRan=true;window.untrustedInlineRan=false;window.untrustedHandlerRan=false;window.policyViolations=[];document.addEventListener('securitypolicyviolation',function(event){window.policyViolations.push(event.effectiveDirective)})</script><script>window.untrustedInlineRan=true</script><button id="probe" onclick="window.untrustedHandlerRan=true">Run handler</button></body></html>`,
      }),
    );
    await probe.goto(`${base}/__csp_probe__/`);
    await probe.locator("#probe").click();
    await probe.waitForFunction(() => window.policyViolations?.length >= 2);
    const violations = await probe.evaluate(() => ({
      trusted: window.trustedNonceRan,
      inline: window.untrustedInlineRan,
      handler: window.untrustedHandlerRan,
      violations: window.policyViolations,
    }));
    assert.equal(violations.trusted, true);
    assert.equal(violations.inline, false);
    assert.equal(violations.handler, false);
    assert(violations.violations.length >= 2);
    await probe.close();
    const second = await page.request.get(`${base}/help/`, {
      headers: {
        "X-Nonce": nonce,
        "Content-Security-Policy": "script-src 'unsafe-inline'",
      },
    });
    const secondNonce = /'nonce-([^']+)'/.exec(
      second.headers()["content-security-policy"],
    )?.[1];
    assert(secondNonce && secondNonce !== nonce);
    assert.match(second.headers()["cache-control"], /no-store/);
    await page.getByRole("link", { name: "Home", exact: true }).first().click();
    await page.waitForURL(base + "/");
    await page.locator("[data-ready=true]").waitFor();
    await page.goBack();
    await page.waitForURL("**/help/");
    await page.locator("[data-ready=true]").waitFor();
    assert.deepEqual(errors, []);
    results.push({
      browser: name,
      status: "PASS",
      rejectedInlineScriptAndHandler: true,
      nonceRotationAndSpoofRejection: true,
      navigation: true,
    });
  } catch (error) {
    results.push({ browser: name, status: "FAIL", error: error.stack });
  } finally {
    await browser.close();
    await writeFile(
      "performance-results/content-security.json",
      JSON.stringify(results, null, 2),
    );
    console.log(results.at(-1));
  }
}
if (results.some((row) => row.status !== "PASS")) process.exitCode = 1;
