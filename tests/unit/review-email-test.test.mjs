import test from "node:test";
import assert from "node:assert/strict";
import {
  localReviewRequest,
  reviewTestEnabled,
  validateReviewPayload,
  readReviewPayload,
} from "../../src/server/delivery/review-test.js";
const env = {
  NODE_ENV: "development",
  ENABLE_REVIEW_EMAIL_TEST: "true",
  EMAIL_DELIVERY_MODE: "test",
};
const body = {
  customerName: "Test customer",
  items: [{ id: "cart-item", design: 1, origin: "basic", basic: {} }],
};
const request = (origin = "http://127.0.0.1:5173") =>
  new Request("http://127.0.0.1:5173/api/dev/review-email/", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
test("Review order test email cannot be enabled on a production site or in live sending mode", () => {
  assert(reviewTestEnabled(env));
  assert(!reviewTestEnabled({ ...env, NODE_ENV: "production" }));
  assert(!reviewTestEnabled({ ...env, EMAIL_DELIVERY_MODE: "live" }));
  assert(!reviewTestEnabled({ ...env, ENABLE_REVIEW_EMAIL_TEST: "false" }));
});
test("only same-origin local JSON requests may trigger test delivery", () => {
  assert(localReviewRequest(request(), env));
  assert(
    localReviewRequest(
      new Request("http://localhost:5173/api/dev/review-email/", {
        headers: {
          host: "127.0.0.1:5173",
          origin: "http://127.0.0.1:5173",
          "Content-Type": "application/json",
        },
      }),
      env,
    ),
  );
  assert(!localReviewRequest(request("https://untrusted.example"), env));
  assert(
    !localReviewRequest(
      new Request("https://vizhainvite.netlify.app/api/dev/review-email/", {
        headers: {
          origin: "https://vizhainvite.netlify.app",
          "Content-Type": "application/json",
        },
      }),
      env,
    ),
  );
  assert(
    !localReviewRequest(
      new Request("http://127.0.0.1:5173/api/dev/review-email/"),
      env,
    ),
  );
});
test("cart payload excludes recipient and paid status and rejects duplicate or excessive items", async () => {
  assert.deepEqual(
    validateReviewPayload({
      ...body,
      to: "different@example.com",
      paymentStatus: "paid",
    }),
    body,
  );
  assert.deepEqual(await readReviewPayload(request()), body);
  assert.throws(() => validateReviewPayload({ ...body, items: [] }));
  assert.throws(() =>
    validateReviewPayload({ ...body, items: [body.items[0], body.items[0]] }),
  );
  assert.throws(() =>
    validateReviewPayload({
      ...body,
      items: Array.from({ length: 6 }, (_, i) => ({
        ...body.items[0],
        id: `item-${i}`,
      })),
    }),
  );
});
