import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const document = JSON.parse(
  await readFile(new URL("../../docs/api/openapi.json", import.meta.url)),
);
test("OpenAPI references resolve and every production route has an operation or explicit exclusion", async () => {
  const ids = new Set();
  function visit(value) {
    if (!value || typeof value !== "object") return;
    if (value.$ref) {
      assert(value.$ref.startsWith("#/"), "No remote schema dependencies");
      let target = document;
      for (const key of value.$ref.slice(2).split("/"))
        target = target?.[key.replaceAll("~1", "/").replaceAll("~0", "~")];
      assert(target, `Unresolved reference: ${value.$ref}`);
    }
    for (const item of Object.values(value)) visit(item);
  }
  visit(document);
  for (const operations of Object.values(document.paths))
    for (const operation of Object.values(operations)) {
      assert(!ids.has(operation.operationId));
      ids.add(operation.operationId);
      for (const field of [
        "x-auth-policy",
        "x-rate-policy",
        "x-idempotency-policy",
        "x-timeout-policy",
      ])
        assert(operation[field]);
      assert(operation.responses["200"].content["application/json"].schema);
    }
  assert.equal(ids.size, 49);
  assert.equal(
    document.paths["/api/delivery/webhook/"].post["x-auth-policy"],
    "resend-webhook",
  );
  assert.equal(
    document.paths["/api/admin/orders/"].post["x-auth-policy"],
    "admin-session-origin",
  );
  assert.equal(
    document.components.schemas.adminOrdersResponse.properties.orders.maxItems,
    10,
  );
  for (const id of ["adminVideos", "adminVideoDetail", "adminVideoChange"])
    assert(ids.has(id));
  assert.equal(
    document.paths["/api/admin/roles/"].post["x-auth-policy"],
    "admin-session-origin",
  );
  const root = new URL("../../src/app/api/", import.meta.url);
  for (const path of await readdir(root, { recursive: true })) {
    if (!/route\.(ts|js)$/.test(path)) continue;
    const normalized =
      "/api/" +
      path
        .replace(/route\.(ts|js)$/, "")
        .replace("[id]", "{id}")
        .replace("[part]", "{part}");
    if (
      normalized === "/api/auth/[...all]/" ||
      normalized === "/api/dev/review-email/" ||
      normalized === "/api/admin/templates/{id}/preview/"
    )
      continue;
    const source = await readFile(new URL(path, root), "utf8");
    for (const [, method] of source.matchAll(
      /export\s+(?:(?:async\s+)?function|const)\s+(GET|POST|PUT|DELETE|PATCH)\b/g,
    ))
      assert(
        document.paths[normalized]?.[method.toLowerCase()],
        `Missing contract: ${method} ${normalized}`,
      );
  }
});
