import { createSecureServer } from "node:http2";
import { request } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash, X509Certificate } from "node:crypto";
// Optional loopback-only transport check. Production CDNs use multiplexed HTTP/2;
// keep the original HTTP/1.1 benchmark available and label the result explicitly.
export async function qualityHTTP2(backendPort) {
  const directory = await mkdtemp(join(tmpdir(), "vizha-quality-tls-"));
  const key = join(directory, "key.pem"),
    cert = join(directory, "cert.pem");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
    ],
    { stdio: "ignore" },
  );
  const certificate = await readFile(cert);
  const spki = createHash("sha256")
    .update(
      new X509Certificate(certificate).publicKey.export({
        type: "spki",
        format: "der",
      }),
    )
    .digest("base64");
  const hops = new Set([
    "connection",
    "keep-alive",
    "transfer-encoding",
    "upgrade",
    "proxy-connection",
    "te",
  ]);
  const server = createSecureServer(
    { key: await readFile(key), cert: certificate, allowHTTP1: true },
    (req, res) => {
      const headers = Object.fromEntries(
        Object.entries(req.headers).filter(
          ([k]) => !k.startsWith(":") && !hops.has(k),
        ),
      );
      headers.host = req.headers[":authority"] || req.headers.host;
      headers["x-forwarded-proto"] = "https";
      headers["x-forwarded-host"] = headers.host;
      const upstream = request(
        {
          hostname: "127.0.0.1",
          port: backendPort,
          path: req.url,
          method: req.method,
          headers,
        },
        (reply) => {
          res.writeHead(
            reply.statusCode,
            Object.fromEntries(
              Object.entries(reply.headers).filter(([k]) => !hops.has(k)),
            ),
          );
          reply.pipe(res);
        },
      );
      upstream.on("error", () => {
        if (!res.headersSent) res.writeHead(502);
        res.end();
      });
      req.on("aborted", () => upstream.destroy());
      res.on("close", () => upstream.destroy());
      req.pipe(upstream);
    },
  );
  const sockets = new Set();
  server.on("connection", (s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    origin: `https://127.0.0.1:${server.address().port}`,
    spki,
    close: async () => {
      for (const s of sockets) s.destroy();
      await new Promise((resolve) => server.close(resolve));
      await rm(directory, { recursive: true, force: true });
    },
  };
}
