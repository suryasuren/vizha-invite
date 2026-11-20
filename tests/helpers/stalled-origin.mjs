import assert from "node:assert/strict";
import { createServer } from "node:http";

/** Real same-origin network stalls; browser request interception can mask aborts. */
export async function stalledOrigin(upstream) {
  assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
  assert.equal(new URL(upstream).hostname, "127.0.0.1");
  const requests = [];
  let mode = "headers";
  const server = createServer(async (request, response) => {
    try {
      const target = new URL(request.url, upstream);
      if (
        target.origin !== upstream ||
        !["GET", "HEAD"].includes(request.method)
      ) {
        response.writeHead(405).end();
        return;
      }
      if (target.pathname === "/api/orders/" && mode !== "pass") {
        const entry = { started: performance.now(), mode, closed: false };
        requests.push(entry);
        response.once("close", () => {
          entry.closed = true;
        });
        if (mode === "body") {
          response.writeHead(200, {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          });
          response.write('{"orders":');
        }
        return;
      }
      const headers = new Headers();
      for (const [name, value] of Object.entries(request.headers))
        if (
          typeof value === "string" &&
          !["host", "connection", "accept-encoding"].includes(name)
        )
          headers.set(name, value);
      const result = await fetch(target, {
        method: request.method,
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(20000),
      });
      for (const [name, value] of result.headers)
        if (
          ![
            "content-encoding",
            "content-length",
            "transfer-encoding",
            "connection",
            "set-cookie",
          ].includes(name)
        )
          response.setHeader(name, value);
      const cookies = result.headers.getSetCookie();
      if (cookies.length) response.setHeader("Set-Cookie", cookies);
      response.writeHead(result.status);
      response.end(Buffer.from(await result.arrayBuffer()));
    } catch {
      if (!response.headersSent) response.writeHead(502);
      response.end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    requests,
    setMode(value) {
      assert(["headers", "body", "pass"].includes(value));
      mode = value;
    },
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      }),
  };
}
