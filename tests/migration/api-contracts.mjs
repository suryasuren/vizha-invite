import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { authenticateTestContext, seedTestCart } from "../helpers/test-auth.ts";
import { responseSchemas } from "../../src/server/api/contracts.js";

const base = process.env.AUDIT_URL;
assert(base && new URL(base).hostname === "127.0.0.1");
assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext();
const guest = await browser.newContext();
const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, status: "PASS" });
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.stack });
  }
}
async function body(response, name, status = 200) {
  assert.equal(response.status(), status, await response.text());
  const value = await response.json();
  assert(
    responseSchemas[name].safeParse(value).success,
    `Response violates ${name}`,
  );
  assert.match(response.headers()["x-request-id"], /^[a-f0-9-]{36}$/);
  assert.equal(response.headers()["x-content-type-options"], "nosniff");
  if (name !== "catalogue")
    assert.match(response.headers()["cache-control"], /no-store/);
  return value;
}
const headers = { Origin: base };
try {
  await check("public and anonymous DTOs retain v1 shapes", async () => {
    for (const [path, schema] of [
      ["health", "health"],
      ["session", "session"],
      ["catalogue", "catalogue"],
      ["storefront/catalogue", "storefront"],
      ["payments/config", "paymentConfig"],
    ])
      await body(await guest.request.get(`${base}/api/${path}/`), schema);
    assert.deepEqual(
      await (await guest.request.get(`${base}/api/session/`)).json(),
      { user: null },
    );
    const catalogueURL = `${base}/api/storefront/catalogue/`;
    const legacy = await body(
      await guest.request.get(catalogueURL),
      "storefront",
    );
    const summary = await body(
      await guest.request.get(`${catalogueURL}?summary=true`),
      "storefront",
    );
    assert.deepEqual(summary, {
      ...legacy,
      products: legacy.products.map((p) => ({ ...p, templateDocument: null })),
    });
    assert(JSON.stringify(summary).length < JSON.stringify(legacy).length);
    const template = legacy.products.find((p) => p.templateDocument);
    assert(template, "The fixture must include a persisted editor document");
    const detail = await body(
      await guest.request.get(`${catalogueURL}?design=${template.id}`),
      "storefront",
    );
    assert.deepEqual(detail.products, [template]);
    assert.equal(detail.hasMore, false);
    for (const query of [
      "summary=true&summary=false",
      "design=1&summary=true",
      "design=2147483648",
      "design=1&page=2",
    ])
      await body(
        await guest.request.get(`${catalogueURL}?${query}`),
        "error",
        400,
      );
  });
  await check(
    "protected routes reject guests and invalid origins with private errors",
    async () => {
      for (const path of ["cart", "orders"])
        await body(
          await guest.request.get(`${base}/api/${path}/`),
          "error",
          401,
        );
      await body(
        await guest.request.post(`${base}/api/profile/`, { headers, data: {} }),
        "error",
        401,
      );
      await body(
        await guest.request.post(`${base}/api/payments/status/`, {
          headers,
          data: { orderId: "order_absent" },
        }),
        "error",
        401,
      );
      await body(
        await guest.request.post(`${base}/api/auth/sign-out/`, {
          headers: { Origin: "https://untrusted.invalid" },
          data: {},
        }),
        "error",
        403,
      );
      await body(
        await guest.request.get(`${base}/api/auth/get-session/`),
        "error",
        404,
      );
    },
  );
  await check(
    "framework methods and development tools have explicit production behavior",
    async () => {
      for (const path of [
        "health",
        "session",
        "cart",
        "catalogue",
        "storefront/catalogue",
        "orders",
        "payments/config",
      ]) {
        const head = await guest.request.head(`${base}/api/${path}/`);
        assert.equal((await head.body()).length, 0);
        const options = await guest.request.fetch(`${base}/api/${path}/`, {
          method: "OPTIONS",
        });
        assert.equal(options.status(), 204);
        assert.match(options.headers().allow, /GET/);
        const unsupported = await guest.request.patch(`${base}/api/${path}/`, {
          data: {},
        });
        assert.equal(unsupported.status(), 405);
      }
      assert.equal(
        (await guest.request.get(`${base}/api/dev/review-email/`)).status(),
        404,
      );
      assert.equal(
        (
          await guest.request.post(`${base}/api/dev/review-email/`, {
            headers,
            data: {},
          })
        ).status(),
        403,
      );
    },
  );
  await authenticateTestContext(context, base);
  await check(
    "authenticated DTOs keep identity, profile and empty history compatible",
    async () => {
      const session = await body(
        await context.request.get(`${base}/api/session/`),
        "session",
      );
      assert.equal(session.needsOnboarding, false);
      assert(session.profile.onboarding_completed_at);
      await body(await context.request.get(`${base}/api/orders/`), "orders");
      await body(await context.request.get(`${base}/api/cart/`), "cart");
    },
  );
  await check(
    "cart concurrency errors and repeated deletes preserve saved state",
    async () => {
      const item = await seedTestCart(context, base);
      const before = await body(
        await context.request.get(`${base}/api/cart/`),
        "cart",
      );
      await body(
        await context.request.put(`${base}/api/cart/`, {
          headers,
          data: { items: before.items, revision: before.revision - 1 },
        }),
        "error",
        409,
      );
      assert.deepEqual(
        (await (await context.request.get(`${base}/api/cart/`)).json()).items,
        before.items,
      );
      const removed = await body(
        await context.request.delete(`${base}/api/cart/items/${item.id}/`, {
          headers,
          data: { expectedUpdatedAt: item.updatedAt },
        }),
        "cart",
      );
      const retried = await body(
        await context.request.delete(`${base}/api/cart/items/${item.id}/`, {
          headers,
          data: { expectedUpdatedAt: item.updatedAt },
        }),
        "cart",
      );
      assert.deepEqual(retried, removed);
      await body(
        await context.request.put(`${base}/api/cart/`, {
          headers,
          data: { items: [], revision: removed.revision },
        }),
        "cartWrite",
      );
    },
  );
  await check(
    "malformed authenticated requests never reach payment creation",
    async () => {
      for (const path of [
        "payments/orders",
        "payments/verify",
        "payments/status",
      ]) {
        for (const data of [null, [], {}, { orderId: ["order_fake"] }])
          await body(
            await context.request.post(`${base}/api/${path}/`, {
              headers: { ...headers, "Content-Type": "application/json" },
              data: JSON.stringify(data),
            }),
            "error",
            400,
          );
      }
      await body(
        await context.request.post(`${base}/api/payments/status/`, {
          headers: { ...headers, "Content-Type": "text/plain" },
          data: "{}",
        }),
        "error",
        415,
      );
      await body(
        await context.request.post(`${base}/api/profile/`, {
          headers,
          data: { name: "Injected", email: "other@example.com" },
        }),
        "error",
        400,
      );
    },
  );
  await check(
    "webhook signatures authenticate raw bytes before parsing and unsupported events are repeatable",
    async () => {
      await body(
        await guest.request.post(`${base}/api/payments/webhook/`, {
          data: "{}",
        }),
        "error",
        400,
      );
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
      assert(secret);
      const payload = JSON.stringify({ event: "contract.unsupported" });
      const signature = createHmac("sha256", secret)
        .update(payload)
        .digest("hex");
      const signed = {
        "x-razorpay-signature": signature,
        "x-razorpay-event-id": "contract-unsupported",
      };
      for (let i = 0; i < 2; i++)
        await body(
          await guest.request.post(`${base}/api/payments/webhook/`, {
            headers: signed,
            data: payload,
          }),
          "webhook",
        );
      await body(
        await guest.request.post(`${base}/api/payments/webhook/`, {
          headers: signed,
          data: payload + " ",
        }),
        "error",
        400,
      );
      for (const invalidPayload of [null, [], true, 1, "private-payload"]) {
        const invalid = JSON.stringify({
          event: "payment.captured",
          payload: invalidPayload,
        });
        await body(
          await guest.request.post(`${base}/api/payments/webhook/`, {
            headers: {
              ...signed,
              "x-razorpay-signature": createHmac("sha256", secret)
                .update(invalid)
                .digest("hex"),
            },
            data: invalid,
          }),
          "error",
          400,
        );
      }
    },
  );
  await check(
    "logout revokes the actual browser cookie and is repeatable",
    async () => {
      const cookies = await context.cookies();
      assert(
        cookies.some((value) => value.httpOnly && value.sameSite === "Lax"),
      );
      for (let i = 0; i < 2; i++)
        await body(
          await context.request.post(`${base}/api/auth/sign-out/`, {
            headers,
            data: {},
          }),
          "auth",
        );
      assert.deepEqual(
        await body(
          await context.request.get(`${base}/api/session/`),
          "session",
        ),
        { user: null },
      );
      await body(await context.request.get(`${base}/api/cart/`), "error", 401);
    },
  );
} finally {
  await context.close();
  await guest.close();
  await browser.close();
  await mkdir("performance-results", { recursive: true });
  await writeFile(
    "performance-results/api-contracts.json",
    JSON.stringify(results, null, 2),
  );
}
console.log(results);
if (results.length !== 8 || results.some((row) => row.status !== "PASS"))
  process.exitCode = 1;
