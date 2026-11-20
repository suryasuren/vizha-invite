import assert from "node:assert/strict";
import { connect } from "node:http2";
import { request } from "node:https";
import { Resolver } from "node:dns/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { chromium } from "playwright";

const app = "https://vizha-readiness-1a7b6313.netlify.app";
const assets = "https://assets.vizhainvites.com";
const manifest = JSON.parse(
  await readFile("src/server/website-assets.json", "utf8"),
);
const [assetPath, asset] = Object.entries(manifest)[0];
const checks = [];
const output = "performance-results/six-batches/transport.json";
await mkdir("performance-results/six-batches", { recursive: true });
await writeFile(output, JSON.stringify({ status: "INCOMPLETE" }));
async function check(name, action) {
  try {
    checks.push({ name, ...(await action()), status: "PASS" });
  } catch (error) {
    checks.push({
      name,
      status: "FAIL",
      error: error.code || error.name,
      message: String(error.message).slice(0, 240),
    });
  }
}
function head(origin, path, h2) {
  return new Promise((resolve, reject) => {
    let session, req;
    const timer = setTimeout(() => finish(Error("Transport deadline")), 15000);
    let settled = false;
    function finish(error, result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req?.destroy();
      session?.destroy();
      error ? reject(error) : resolve(result);
    }
    if (h2) {
      session = connect(origin, {
        rejectUnauthorized: true,
        minVersion: "TLSv1.2",
      });
      session.on("error", (error) => finish(error));
      session.once("connect", () => {
        req = session.request({ ":method": "HEAD", ":path": path });
        req.on("error", (error) => finish(error));
        req.on("response", (headers) =>
          finish(null, {
            status: headers[":status"],
            protocol: session.alpnProtocol,
            cache: headers["cache-control"] || null,
          }),
        );
        req.end();
      });
    } else {
      req = request(
        new URL(path, origin),
        {
          method: "HEAD",
          rejectUnauthorized: true,
          minVersion: "TLSv1.2",
          agent: false,
        },
        (response) =>
          finish(null, {
            status: response.statusCode,
            protocol: `http/${response.httpVersion}`,
            cache: response.headers["cache-control"] || null,
          }),
      );
      req.on("error", (error) => finish(error));
      req.end();
    }
  });
}
for (const server of ["1.1.1.1", "8.8.8.8"])
  await check(`DNS delegation and website address via ${server}`, async () => {
    const dns = new Resolver({ timeout: 3000, tries: 2 });
    dns.setServers([server]);
    const nameservers = (await dns.resolveNs("vizhainvites.com")).sort();
    assert.deepEqual(nameservers, [
      "malcolm.ns.cloudflare.com",
      "ophelia.ns.cloudflare.com",
    ]);
    const addresses = await dns.resolve4("vizhainvites.com", { ttl: true });
    assert(addresses.some((row) => row.address === "2.57.91.91"));
    const assetAddresses = await dns.resolve4("assets.vizhainvites.com", {
      ttl: true,
    });
    assert(assetAddresses.length > 0);
    return {
      resolver: server,
      nameservers,
      website: addresses,
      assets: assetAddresses,
    };
  });
for (const h2 of [false, true])
  for (const [origin, path] of [
    [app, "/api/session/"],
    [app, assetPath],
    [assets, "/" + asset.key],
  ])
    await check(
      `${h2 ? "HTTP/2" : "HTTP/1.1"} ${origin}${path === "/api/session/" ? path : "/immutable-asset"}`,
      async () => {
        const result = await head(origin, path, h2);
        assert.equal(result.status, 200);
        assert.equal(result.protocol, h2 ? "h2" : "http/1.1");
        if (path === "/api/session/") assert.match(result.cache, /no-store/);
        return {
          httpStatus: result.status,
          protocol: result.protocol,
          cache: result.cache,
        };
      },
    );
const openssl = process.env.OPENSSL_BINARY || "openssl";
for (const host of [new URL(app).hostname, new URL(assets).hostname])
  for (const version of ["tls1", "tls1_1"])
    await check(`Peer rejects ${version} for ${host}`, async () => {
      let result;
      try {
        result = await promisify(execFile)(
          openssl,
          [
            "s_client",
            "-connect",
            `${host}:443`,
            "-servername",
            host,
            `-${version}`,
            "-cipher",
            "DEFAULT:@SECLEVEL=0",
            "-brief",
          ],
          { timeout: 10000, maxBuffer: 65536 },
        );
      } catch (error) {
        result = error;
      }
      const text = `${result.stdout || ""}\n${result.stderr || ""}`;
      assert.match(
        text,
        /alert protocol version|alert handshake failure/i,
        "A local unsupported protocol is not evidence of server rejection",
      );
      return { peerRejectedLegacyProtocol: true };
    });
for (const forceQuic of [true, false])
  await check(
    forceQuic
      ? "R2 edge HTTP/3 byte integrity"
      : "R2 edge TCP fallback byte integrity",
    async () => {
      const browser = await chromium.launch({
        channel: "chrome",
        args: forceQuic
          ? [
              "--enable-quic",
              "--origin-to-force-quic-on=assets.vizhainvites.com:443",
            ]
          : ["--disable-quic"],
      });
      try {
        const page = await browser.newPage();
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Network.enable");
        let protocol;
        const url = `${assets}/${asset.key}`;
        cdp.on("Network.responseReceived", ({ response }) => {
          if (response.url === url) protocol = response.protocol;
        });
        const response = await page.goto(url, { timeout: 20000 });
        assert.equal(response.status(), 200);
        assert.equal(
          createHash("sha256")
            .update(await response.body())
            .digest("hex"),
          asset.sha256,
        );
        assert.equal(protocol, forceQuic ? "h3" : "h2");
        return { protocol, bytes: asset.bytes, checksumVerified: true };
      } finally {
        await browser.close();
      }
    },
  );
const report = {
  status: checks.every((row) => row.status === "PASS") ? "PASS" : "FAIL",
  checkedAt: new Date().toISOString(),
  scope:
    "Bounded public DNS, TLS and negotiated transport checks. HTTP/3 applies to the Cloudflare asset edge; the Netlify application is verified with HTTP/2 and HTTP/1.1. No application HTTP/3 or volumetric-attack certification is inferred.",
  checks,
};
await writeFile(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report));
if (report.status !== "PASS") process.exitCode = 1;
