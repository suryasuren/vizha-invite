import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import ts from "typescript";
import { chromium, firefox, webkit } from "playwright";

const modules = new Map();
for (const name of ["network", "request-queue", "response-body"])
  modules.set(
    `/modules/${name}.js`,
    await readFile(`src/lib/browser/${name}.js`, "utf8"),
  );
for (const name of ["browser-scope", "view-motion"])
  modules.set(
    `/modules/${name}.js`,
    ts.transpileModule(
      (await readFile(`src/lib/${name}.ts`, "utf8")).replace(
        '"./view-motion"',
        '"./view-motion.js"',
      ),
      {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
        },
      },
    ).outputText,
  );
modules.set(
  "/harness.js",
  `import initialize from '/modules/network.js';
import {BrowserScope} from '/modules/browser-scope.js';
window.createFixture=()=>{const scope=new BrowserScope(document.body,()=>{});const services={};initialize(scope,services);return {scope,network:services.VizhaNetwork};};`,
);
const bytes = Buffer.from(Array.from({ length: 65536 }, (_, i) => i % 251));
const requests = [];
let active = 0,
  peak = 0;
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (modules.has(url.pathname)) {
    res.writeHead(200, {
      "Content-Type": "text/javascript",
      "Cache-Control": "no-store",
    });
    return res.end(modules.get(url.pathname));
  }
  if (url.pathname === "/") {
    res.writeHead(200, {
      "Content-Type": "text/html",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; connect-src 'self' blob:; base-uri 'none'",
    });
    return res.end(
      '<!doctype html><html><body><script type="module" src="/harness.js"></script></body></html>',
    );
  }
  const entry = { path: url.pathname, query: url.search, closed: false };
  requests.push(entry);
  active++;
  peak = Math.max(peak, active);
  let timer;
  res.once("close", () => {
    entry.closed = true;
    active--;
    clearInterval(timer);
  });
  if (url.pathname === "/hold" || url.pathname === "/stall-headers") return;
  if (url.pathname === "/redirect") {
    res.writeHead(307, { Location: "/redirect-target" });
    return res.end();
  }
  if (url.pathname === "/blob") {
    res.writeHead(200, { "Content-Type": "application/octet-stream" });
    return res.end(bytes);
  }
  if (url.pathname === "/oversized") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    const chunk = Buffer.alloc(128 * 1024, 65);
    timer = setInterval(() => res.write(chunk), 5);
    return;
  }
  res.writeHead(200, {
    "Content-Type": url.pathname === "/html" ? "text/html" : "application/json",
  });
  if (url.pathname === "/stall-body") {
    res.write('{"value":');
    return;
  }
  if (url.pathname === "/invalid-utf8") return res.end(Buffer.from([0xff]));
  if (url.pathname === "/html")
    return res.end("<html>private diagnostic</html>");
  if (url.pathname === "/invalid-json") return res.end('{"private diagnostic"');
  timer = setTimeout(() => res.end('{"ok":true}'), 30);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const results = [];
const reportPath = "performance-results/download-network.json";
await mkdir("performance-results", { recursive: true });
await writeFile(reportPath, JSON.stringify({ status: "INCOMPLETE" }));
async function until(test) {
  for (let i = 0; i < 100 && !test(); i++)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert(test(), "Expected network lifecycle did not settle");
}
try {
  for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
    const browser = await engine.launch(
      name === "chromium" ? { channel: "chrome" } : {},
    );
    const checks = [];
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(origin);
      await page.waitForFunction(() => Boolean(window.createFixture));
      requests.length = 0;
      const dedup = await page.evaluate(async () => {
        const { scope, network } = window.createFixture();
        try {
          const a = network.json("/data"),
            b = network.json("/data");
          return {
            same: a === b,
            values: await Promise.all([
              a,
              b,
              a.then(() => network.json("/data")),
            ]),
          };
        } finally {
          scope.dispose();
        }
      });
      assert(dedup.same);
      assert.deepEqual(dedup.values, [
        { ok: true },
        { ok: true },
        { ok: true },
      ]);
      assert.equal(requests.filter((r) => r.path === "/data").length, 2);
      checks.push(
        "Concurrent reads deduplicate; completed reads can be requested again",
      );
      for (const path of [
        "/redirect",
        "/html",
        "/invalid-json",
        "/invalid-utf8",
        "/oversized",
        "/stall-headers",
        "/stall-body",
      ]) {
        const result = await page.evaluate(async (path) => {
          const { scope, network } = window.createFixture();
          const started = performance.now();
          try {
            let error = null;
            try {
              await network[path === "/oversized" ? "text" : "json"](
                path,
                1000,
              );
            } catch (e) {
              error = { name: e.name, message: e.message };
            }
            return {
              error,
              elapsed: performance.now() - started,
              recovered: await network.json("/data"),
            };
          } finally {
            scope.dispose();
          }
        }, path);
        assert(result.error, `${path} unexpectedly succeeded`);
        assert(!result.error.message.includes("private diagnostic"));
        assert.deepEqual(result.recovered, { ok: true });
        if (path.startsWith("/stall")) {
          assert.equal(result.error.name, "TimeoutError");
          assert(result.elapsed >= 900 && result.elapsed < 3000);
        }
        await until(() =>
          requests.filter((r) => r.path === path).every((r) => r.closed),
        );
        checks.push(
          `${path}: safe rejection, closed connection and fresh-read recovery`,
        );
      }
      assert.equal(
        requests.filter((r) => r.path === "/redirect-target").length,
        0,
      );
      await until(() => active === 0);
      requests.length = 0;
      peak = 0;
      await page.evaluate(() => {
        window.queueFixture = window.createFixture();
        window.queueResult = Promise.allSettled(
          Array.from({ length: 133 }, (_, i) =>
            window.queueFixture.network.blob(`/hold?i=${i}`, 10000),
          ),
        );
      });
      await until(() => requests.length === 4);
      assert.equal(peak, 4);
      const queue = await page.evaluate(async () => {
        window.queueFixture.scope.dispose();
        return (await window.queueResult).map((r) => ({
          status: r.status,
          name: r.reason?.name,
          code: r.reason?.code,
        }));
      });
      assert.equal(queue.filter((r) => r.code === "CLIENT_BUSY").length, 1);
      assert.equal(queue.filter((r) => r.name === "AbortError").length, 132);
      await until(() => active === 0);
      assert.equal(requests.length, 4);
      checks.push(
        "Four active downloads; bounded queue rejects overflow; disposal aborts 132 requests without starting queued work",
      );
      const blob = await page.evaluate(async () => {
        const { scope, network } = window.createFixture();
        const value = await network.blob("/blob");
        const data = new Uint8Array(await value.arrayBuffer());
        const hash = [
          ...new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
        ]
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
        const url = scope.createObjectURL(value);
        const before = (await fetch(url)).ok;
        scope.dispose();
        let revoked = false;
        try {
          await fetch(url);
        } catch {
          revoked = true;
        }
        return { hash, size: value.size, type: value.type, before, revoked };
      });
      assert.deepEqual(blob, {
        hash: createHash("sha256").update(bytes).digest("hex"),
        size: bytes.length,
        type: "application/octet-stream",
        before: true,
        revoked: true,
      });
      // WebKit emits a pageerror for the deliberately forbidden redirect even
      // though fetch rejects and the caller handles it. Retain that diagnostic;
      // every other error remains a failure.
      const expectedNetworkErrors = errors.filter(
        (message) =>
          name === "webkit" &&
          message.endsWith("/redirect due to access control checks."),
      );
      assert(expectedNetworkErrors.length <= 1);
      assert.deepEqual(
        errors.filter((message) => !expectedNetworkErrors.includes(message)),
        [],
      );
      checks.push(
        "Binary bytes and MIME preserved; page-owned object URL is revoked on disposal",
      );
      results.push({
        browser: name,
        status: "PASS",
        checks,
        expectedNetworkErrors,
      });
    } catch (error) {
      results.push({
        browser: name,
        status: "FAIL",
        checks,
        error: error.message,
      });
    } finally {
      await browser.close();
      server.closeAllConnections();
    }
  }
} finally {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
const report = {
  status:
    results.length === 3 && results.every((r) => r.status === "PASS")
      ? "PASS"
      : "FAIL",
  checkedAt: new Date().toISOString(),
  scope:
    "Exact network/scope source modules in real browsers against loopback HTTP sockets. No hosted artifact, checkout, customer export or provider acceptance is inferred.",
  results,
};
await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report));
if (report.status !== "PASS") process.exitCode = 1;
