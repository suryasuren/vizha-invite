import archivedImages from "../../src/server/website-assets.json" with { type: "json" };
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { inventoryAssets } from "./inventory.mjs";

const origin = "https://assets.vizhainvites.com";
const inventory = await inventoryAssets(process.cwd());
const objects = [
  ...Object.entries(archivedImages).map(([url, object]) => ({
    ...object,
    source: `public${url}`,
  })),
  ...inventory.objects.filter(
    (object) =>
      object.visibility === "public" && !archivedImages[object.originalURL],
  ),
];
const results = [];
let next = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (next < objects.length) {
      const object = objects[next++];
      try {
        const response = await fetch(
          `${origin}/${object.key.split("/").map(encodeURIComponent).join("/")}`,
          {
            headers: { Origin: "https://vizha-readiness-1a7b6313.netlify.app" },
            redirect: "error",
            signal: AbortSignal.timeout(60000),
          },
        );
        if (response.status !== 200) {
          await response.body?.cancel();
          throw Error(`HTTP ${response.status}`);
        }
        if (
          !response.headers.get("content-encoding") &&
          Number(response.headers.get("content-length")) !== object.bytes
        ) {
          await response.body?.cancel();
          throw Error("Content length mismatch");
        }
        const bytes = Buffer.from(await response.arrayBuffer());
        const sha256 = createHash("sha256").update(bytes).digest("hex");
        const passed =
          bytes.length === object.bytes &&
          sha256 === object.sha256 &&
          response.headers.get("access-control-allow-origin") === "*" &&
          response.headers.get("cache-control")?.includes("immutable") &&
          response.headers.get("content-type")?.split(";")[0] ===
            object.mimeType;
        results.push({
          source: object.source,
          key: object.key,
          passed,
          status: response.status,
          sha256,
          cors: response.headers.get("access-control-allow-origin"),
          cacheControl: response.headers.get("cache-control"),
          contentType: response.headers.get("content-type"),
        });
      } catch {
        results.push({ source: object.source, key: object.key, passed: false });
      }
      if (results.length % 25 === 0)
        console.log(
          JSON.stringify({ checked: results.length, total: objects.length }),
        );
    }
  }),
);
const report = {
  checkedAt: new Date().toISOString(),
  origin,
  total: objects.length,
  passed: results.filter((r) => r.passed).length,
  objects: results.sort((a, b) => a.source.localeCompare(b.source)),
};
await mkdir(".local/assets", { recursive: true, mode: 0o700 });
await writeFile(
  ".local/assets/r2-public-verification.json",
  `${JSON.stringify(report, null, 2)}\n`,
  { mode: 0o600 },
);
console.log(JSON.stringify({ total: report.total, passed: report.passed }));
if (report.total !== report.passed) process.exitCode = 1;
