import { responseSchemas } from "../../src/server/api/contracts.js";
import { hostedOrigin } from "./hosted-edge-probes.mjs";

export async function probeHostedCatalogue(origin, request = fetch) {
  const base = hostedOrigin(origin);
  const checks = [];
  async function probe(path, schema, status, inspect) {
    const result = { path, status: "FAIL", failures: [] };
    checks.push(result);
    try {
      const response = await request(new URL(path, base), {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: { Accept: "application/json" },
      });
      if (response.status !== status)
        result.failures.push(`Expected HTTP ${status}`);
      if (
        !/^application\/json(?:;|$)/i.test(
          response.headers.get("content-type") || "",
        )
      ) {
        await response.body?.cancel();
        throw Error("Expected JSON");
      }
      const body = await response.json();
      if (!responseSchemas[schema].safeParse(body).success)
        throw Error("Contract mismatch");
      if (!/^[a-f0-9-]{36}$/i.test(response.headers.get("x-request-id") || ""))
        result.failures.push("Missing correlation ID");
      if (
        (schema === "error" || schema === "storefront") &&
        !/no-store/.test(response.headers.get("cache-control") || "")
      )
        result.failures.push("Missing no-store policy");
      if (!inspect(body)) result.failures.push("Response semantics mismatch");
      result.status = result.failures.length ? "FAIL" : "PASS";
      return result.status === "PASS" ? body : null;
    } catch {
      result.failures.push("Request or response validation failed");
      return null;
    }
  }
  for (const [path, schema] of [
    ["/api/catalogue/", "catalogue"],
    ["/api/storefront/catalogue/", "storefront"],
  ]) {
    const first = await probe(
      `${path}?page=1`,
      schema,
      200,
      (body) =>
        body.page === 1 &&
        body.products.length <= 50 &&
        new Set(body.products.map((p) => p.id)).size === body.products.length,
    );
    await probe(
      `${path}?page=1`,
      schema,
      200,
      (body) =>
        first !== null && JSON.stringify(body) === JSON.stringify(first),
    );
    await probe(
      `${path}?page=10000`,
      schema,
      200,
      (body) =>
        body.page === 10000 &&
        body.products.length <= 50 &&
        new Set(body.products.map((p) => p.id)).size === body.products.length,
    );
    for (const query of [
      "page=0",
      "page=01",
      "page=10001",
      "page=1.5",
      "page=1&page=2",
      "page=1&page=1",
    ])
      await probe(
        `${path}?${query}`,
        "error",
        400,
        (body) => body.code === "INVALID_QUERY",
      );
    if (schema === "catalogue" && first) {
      for (const category of first.categories.slice(0, 2))
        await probe(
          `${path}?category=${encodeURIComponent(category.slug)}`,
          schema,
          200,
          (body) =>
            body.page === 1 &&
            body.products.length <= 50 &&
            body.products.every((p) =>
              p.categories.some((c) => c.slug === category.slug),
            ),
        );
    }
  }
  for (const query of [
    "category=",
    "category=UPPER",
    "category=one&category=two",
    "category=%27%20OR%201%3D1--",
  ])
    await probe(
      `/api/catalogue/?${query}`,
      "error",
      400,
      (body) => body.code === "INVALID_QUERY",
    );
  return {
    status: checks.every((check) => check.status === "PASS") ? "PASS" : "FAIL",
    checkedAt: new Date().toISOString(),
    scope:
      "Read-only hosted catalogue contracts, stable repeated reads, query forwarding and rejection. Uses current catalogue data; does not certify representative-volume capacity or cross-request snapshot isolation.",
    checks,
  };
}
