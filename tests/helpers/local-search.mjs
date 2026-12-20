import { get } from "node:http";

// The HTTP/2 test proxy and the local Next server listen on different ports.
// Probe Next over loopback HTTP while preserving the host Chrome actually used.
export function localSearchRequest(base, host, path, extra = {}) {
  const url = new URL(path, base);
  if (
    url.protocol !== "http:" ||
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    throw Error("Search policy tests require a loopback HTTP origin");
  return new Promise((resolve, reject) => {
    get(url, { headers: { host, ...extra } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        body += chunk;
      });
      res.on("end", () =>
        resolve({ body, headers: res.headers, status: res.statusCode }),
      );
      res.on("error", reject);
    }).on("error", reject);
  });
}
