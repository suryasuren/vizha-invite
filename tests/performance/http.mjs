import assert from "node:assert/strict";
import { request } from "node:http";
import { gunzipSync } from "node:zlib";
import { writeFile, mkdir } from "node:fs/promises";
const origin = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const results = [];
const get = (pathname, headers = {}, method = "GET") =>
  new Promise((resolve, reject) => {
    const req = request(
      new URL(pathname, origin),
      { headers, method },
      (res) => {
        const chunks = [];
        res.on("data", (b) => chunks.push(b));
        res.on("end", () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
async function test(name, fn) {
  try {
    results.push({ name, status: "PASS", actual: await fn() });
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
  }
}
await test("Next HTML compression, cache validation and security headers", async () => {
  const raw = await get("/"),
    gz = await get("/", { "Accept-Encoding": "gzip" });
  assert.equal(raw.status, 200);
  assert.equal(gz.headers["content-encoding"], "gzip");
  assert.deepEqual(gunzipSync(gz.body), raw.body);
  assert(raw.headers.etag);
  assert.equal(
    (await get("/", { "If-None-Match": raw.headers.etag })).status,
    304,
  );
  assert.equal(raw.headers["x-content-type-options"], "nosniff");
  assert.equal(raw.headers["x-frame-options"], "DENY");
  assert(!raw.headers["x-powered-by"]);
  return { html: raw.body.length, gzip: gz.body.length };
});
await test("Direct entry, redirect, HEAD and unknown route", async () => {
  assert.equal((await get("/studio/?design=1101&language=ta")).status, 200);
  assert.equal((await get("/", {}, "HEAD")).body.length, 0);
  const redirect = await get("/printing/");
  assert([307, 308].includes(redirect.status));
  assert.equal(redirect.headers.location, "/shipping/");
  assert.equal((await get("/no-such-page/")).status, 404);
  assert.equal((await get("/api/storefront/catalogue/")).status, 200);
  return "Expected route behavior";
});
await test("Clean catalogue URL and legacy redirect preserve query parameters", async () => {
  const query = "?occasion=wedding&design=1101&language=ta";
  const redirect = await get("/e-invitations.html" + query);
  assert.equal(redirect.status, 308);
  const destination = new URL(redirect.headers.location, origin);
  assert.equal(destination.pathname, "/e-invitations/");
  assert.equal(destination.search, query);
  const catalogue = await get(destination.pathname + destination.search);
  assert.equal(catalogue.status, 200);
  assert.match(catalogue.body.toString(), /data-page="collection"/);
  assert.match(catalogue.body.toString(), /href="\/e-invitations\/"/);
  assert(!catalogue.body.toString().includes("/e-invitations.html"));
  return "Clean route renders with the original theme; legacy query values retained";
});
await mkdir("performance-results", { recursive: true });
await writeFile(
  "performance-results/http.json",
  JSON.stringify(results, null, 2),
);
console.log(results);
if (results.some((result) => result.status === "FAIL")) process.exitCode = 1;
