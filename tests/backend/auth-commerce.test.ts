import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { createAuthentication } from "../../src/server/auth/factory";
import { otpSender } from "../../src/server/auth/email";
import { handleAuth } from "../../src/server/auth/handler";
import { getCart, saveCart } from "../../src/server/commerce/cart";
import {
  commerceHooks,
  checkoutRecoveryOrder,
  purchaseHistory,
} from "../../src/server/commerce/orders";
import { GET as cartGet, PUT as cartPut } from "../../src/app/api/cart/route";
import { GET as ordersGet } from "../../src/app/api/orders/route";
import { POST as profilePost } from "../../src/app/api/profile/route";
import { backend } from "../../src/server/runtime";
if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  !new URL(process.env.STAGING_DATABASE_URL!).pathname.endsWith("_staging_test")
)
  throw Error("Isolated test database required.");
const base = backendConfig();
const testEmail = `auth-${randomUUID()}@example.com`;
const config = {
  ...base,
  emailAllowlist: [testEmail],
  emailKey: "test-only",
  emailFrom: "Test <test@example.com>",
};
const pool = createPool(config);
const deliveries: { email: string; otp: string }[] = [];
const auth = createAuthentication(config, pool, async (data) => {
  deliveries.push(data);
});
const runtime = { config, pool, auth };
const headers = { Origin: config.origin, "Content-Type": "application/json" };
const call = (
  path: string,
  body: unknown,
  cookie = "",
  origin = config.origin,
) =>
  handleAuth(
    new Request(`${config.origin}/api/auth/${path}/`, {
      method: "POST",
      headers: { ...headers, Origin: origin, Cookie: cookie },
      body: JSON.stringify(body),
    }),
    async () => runtime,
  );
let cookie = "",
  userId = "";
const clearRate = () => pool.query("DELETE FROM request_limits");
after(async () => {
  await pool.end();
  const rt = backend();
  await rt.pool.end();
});
test("environment guard rejects production in development and cross-environment identity", async () => {
  await assertDatabaseIdentity(pool, config);
  await assert.rejects(
    assertDatabaseIdentity(pool, { ...config, environment: "production" }),
  );
  assert.throws(() =>
    backendConfig({
      ...process.env,
      APP_ENV: "production",
      NODE_ENV: "development",
    }),
  );
  assert.throws(() =>
    backendConfig({
      ...process.env,
      PRODUCTION_DATABASE_ID: config.databaseId,
    }),
  );
});
test("Google/password endpoints and cross-origin OTP requests are rejected", async () => {
  assert.equal(
    (await call("sign-in/social", { provider: "google" })).status,
    404,
  );
  assert.equal(
    (
      await call("sign-in/email", {
        email: testEmail,
        password: "not-supported",
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await call(
        "email-otp/send-verification-otp",
        { email: testEmail },
        "",
        "https://attacker.example",
      )
    ).status,
    403,
  );
  assert.equal(deliveries.length, 0);
});
test("OTP is six digits, hashed, expires in five minutes; resend is rate-limited", async () => {
  await clearRate();
  assert.equal(
    (await call("email-otp/send-verification-otp", { email: testEmail }))
      .status,
    200,
  );
  assert.match(deliveries[0].otp, /^\d{6}$/);
  const { rows } = await pool.query(
    'SELECT value,"expiresAt" FROM auth_verifications ORDER BY "createdAt" DESC LIMIT 1',
  );
  assert(!rows[0].value.includes(deliveries[0].otp));
  const seconds = (new Date(rows[0].expiresAt).getTime() - Date.now()) / 1000;
  assert(seconds > 290 && seconds <= 300);
  assert.equal(
    (await call("email-otp/send-verification-otp", { email: testEmail }))
      .status,
    429,
  );
});
test("invalid code cannot authenticate; a valid code is single-use and creates a secure session", async () => {
  const wrong = deliveries[0].otp === "000000" ? "999999" : "000000";
  assert.equal(
    (await call("sign-in/email-otp", { email: testEmail, otp: wrong })).status,
    400,
  );
  const response = await call("sign-in/email-otp", {
    email: testEmail,
    otp: deliveries[0].otp,
  });
  assert.equal(response.status, 200);
  const cookies = response.headers.getSetCookie();
  assert(
    cookies.some((c) => c.includes("HttpOnly") && c.includes("SameSite=Lax")),
  );
  cookie = cookies.map((c) => c.split(";")[0]).join("; ");
  assert.equal((await response.json()).token, undefined);
  const session = await auth.api.getSession({
    headers: new Headers({ cookie }),
  });
  assert(session?.user.emailVerified);
  userId = session!.user.id;
  assert.equal(
    (
      await call("sign-in/email-otp", {
        email: testEmail,
        otp: deliveries[0].otp,
      })
    ).status,
    400,
  );
});
test("profile onboarding accepts verified session and rejects injected email or user identity", async () => {
  const profile = {
    name: "Staging Tester",
    mobile: "9876543210",
    state: "Tamil Nadu",
    whatsappMobile: "+919876543210",
  };
  const req = (body: unknown, cookieHeader = cookie) =>
    new Request(`${config.origin}/api/profile/`, {
      method: "POST",
      headers: { ...headers, Cookie: cookieHeader },
      body: JSON.stringify(body),
    });
  assert.equal((await profilePost(req(profile, ""))).status, 401);
  assert.equal(
    (await profilePost(req({ ...profile, email: "other@example.com" }))).status,
    400,
  );
  assert.equal((await profilePost(req(profile))).status, 200);
  const { rows } = await pool.query(
    "SELECT mobile FROM user_profiles WHERE user_id=$1",
    [userId],
  );
  assert.equal(rows[0].mobile, "+919876543210");
});
test("cart is owner-scoped; concurrent stale writes conflict and preserve the first update", async () => {
  const initial = await getCart(pool, userId);
  assert.equal(initial.revision, 0);
  const item = {
    version: 1,
    id: randomUUID(),
    design: 1,
    language: "ta",
    origin: "basic",
    basic: { heading: "Hello" },
    updatedAt: Date.now(),
  };
  const results = await Promise.allSettled([
    saveCart(pool, userId, { revision: 0, items: [item] }),
    saveCart(pool, userId, { revision: 0, items: [] }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.filter((r) => r.status === "rejected").length, 1);
  assert.equal(
    (await cartGet(new Request(`${config.origin}/api/cart/`))).status,
    401,
  );
  assert.equal(
    (
      await cartPut(
        new Request(`${config.origin}/api/cart/`, {
          method: "PUT",
          headers: { ...headers, Cookie: cookie },
          body: JSON.stringify({ revision: 1, items: [], userId: "other" }),
        }),
      )
    ).status,
    400,
  );
});
test("order snapshots are immutable; duplicate confirmations produce one purchase; other users cannot read it", async () => {
  const suffix = randomUUID().replaceAll("-", "");
  const record = {
    userId,
    orderId: `order_${suffix}`,
    receipt: `test_${suffix}`,
    mode: "test",
    currency: "INR",
    totals: { subtotal: 10000, discount: 0, tax: 1800, total: 11800 },
    details: { email: testEmail },
    items: [{ id: randomUUID(), design: 1, name: "Test invitation" }],
  };
  const hooks = commerceHooks(pool);
  await hooks.onOrder(record);
  await hooks.onOrder(record);
  const state = {
    status: "paid",
    payment: {
      id: `pay_${suffix}`,
      amount: 11800,
      currency: "INR",
      method: "upi",
      status: "captured",
    },
  };
  await hooks.onReconciled(record, state);
  await hooks.onReconciled(record, state);
  await hooks.onReconciled(record, { status: "failed" });
  const history = await purchaseHistory(pool, userId);
  assert.equal(history.orders.length, 1);
  assert.equal(history.orders[0].status, "paid");
  assert.equal(history.orders[0].payments.length, 1);
  assert.equal(history.orders[0].payments[0].method, "upi");
  assert.deepEqual((await purchaseHistory(pool, "other-user")).orders, []);
  await assert.rejects(
    pool.query(
      "UPDATE order_items SET product_name='tampered' WHERE order_id=$1",
      [history.orders[0].id],
    ),
  );
  assert.equal(
    (await ordersGet(new Request(`${config.origin}/api/orders/`))).status,
    401,
  );
  const result = await ordersGet(
    new Request(`${config.origin}/api/orders/?userId=other-user`, {
      headers: { Cookie: cookie },
    }),
  );
  assert.equal((await result.json()).orders[0].orderId, record.orderId);
});
test("expired OTP and exhausted attempts cannot create sessions", async () => {
  await clearRate();
  await call("email-otp/send-verification-otp", { email: testEmail });
  await pool.query(
    "UPDATE auth_verifications SET \"expiresAt\"=now()-interval '1 second'",
  );
  assert.equal(
    (
      await call("sign-in/email-otp", {
        email: testEmail,
        otp: deliveries.at(-1)!.otp,
      })
    ).status,
    400,
  );
  await clearRate();
  await call("email-otp/send-verification-otp", { email: testEmail });
  const otp = deliveries.at(-1)!.otp;
  const wrong = otp === "000000" ? "111111" : "000000";
  for (let n = 0; n < 5; n++) {
    await clearRate();
    assert.equal(
      (await call("sign-in/email-otp", { email: testEmail, otp: wrong }))
        .status,
      400,
    );
  }
  assert.notEqual(
    (await call("sign-in/email-otp", { email: testEmail, otp })).status,
    200,
  );
});
test("concurrent correct OTP submissions create only one successful sign-in", async () => {
  await clearRate();
  await call("email-otp/send-verification-otp", { email: testEmail });
  const otp = deliveries.at(-1)!.otp;
  const results = await Promise.all([
    call("sign-in/email-otp", { email: testEmail, otp }),
    call("sign-in/email-otp", { email: testEmail, otp }),
  ]);
  assert.equal(results.filter((r) => r.status === 200).length, 1);
});
test("application role cannot change schema, migration history, or environment identity", async () => {
  await assert.rejects(
    pool.query("CREATE TABLE unauthorized_table(id integer)"),
  );
  await assert.rejects(pool.query("SELECT * FROM schema_migrations"));
  await assert.rejects(
    pool.query("UPDATE deployment_identity SET environment='production'"),
  );
  const { rows } = await pool.query(
    "SELECT relrowsecurity FROM pg_class WHERE oid='users'::regclass",
  );
  assert.equal(rows[0].relrowsecurity, true);
});
test("logout revokes session and makes protected resources unavailable", async () => {
  assert.equal((await call("sign-out", {}, cookie)).status, 200);
  assert.equal(
    await auth.api.getSession({ headers: new Headers({ cookie }) }),
    null,
  );
  assert.equal(
    (
      await cartGet(
        new Request(`${config.origin}/api/cart/`, {
          headers: { Cookie: cookie },
        }),
      )
    ).status,
    401,
  );
});
test("mail configuration reload refreshes the allowlist without creating another database pool", () => {
  const original = process.env.STAGING_EMAIL_ALLOWLIST;
  const before = backend();
  try {
    process.env.STAGING_EMAIL_ALLOWLIST = "reload-fixture@example.com";
    const refreshed = backend();
    assert.deepEqual(refreshed.config.emailAllowlist, [
      "reload-fixture@example.com",
    ]);
    assert.equal(refreshed.pool, before.pool);
    assert.notEqual(refreshed.auth, before.auth);
    assert.equal(backend(), refreshed);
  } finally {
    if (original === undefined) delete process.env.STAGING_EMAIL_ALLOWLIST;
    else process.env.STAGING_EMAIL_ALLOWLIST = original;
    backend();
  }
});
test("provider rejection is not reported as OTP success and cannot affect a concurrent successful request", async () => {
  await clearRate();
  const accepted = `accepted-${randomUUID()}@example.com`;
  const rejected = `rejected-${randomUUID()}@example.com`;
  const deliveryConfig = {
    ...config,
    emailAllowlist: [accepted, rejected],
    emailFrom: "Test <onboarding@resend.dev>",
  };
  const sender = otpSender(deliveryConfig, async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    return body.to[0] === rejected
      ? Response.json(
          {
            message:
              "You can only send testing emails to your own email address (private@example.com).",
          },
          { status: 403 },
        )
      : Response.json({ id: "captured-delivery-fixture" });
  });
  const deliveryAuth = createAuthentication(deliveryConfig, pool, sender);
  const sendRequest = (email: string) =>
    handleAuth(
      new Request(
        `${config.origin}/api/auth/email-otp/send-verification-otp/`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ email }),
        },
      ),
      async () => ({ config: deliveryConfig, pool, auth: deliveryAuth }),
    );
  const [failure, success] = await Promise.all([
    sendRequest(rejected),
    sendRequest(accepted),
  ]);
  assert.equal(failure.status, 503);
  const failedBody = await failure.json();
  assert.equal(failedBody.code, "EMAIL_TEST_RECIPIENT");
  assert(!JSON.stringify(failedBody).includes("private@example.com"));
  assert.equal(success.status, 200);
  assert.equal((await success.json()).ok, true);
  assert.equal(
    (await pool.query("SELECT id FROM users WHERE email=$1", [rejected]))
      .rowCount,
    0,
  );
});

test("checkout recovery uses the signed-in account and exact current cart, excluding completed or changed orders", async () => {
  const owner = randomUUID(),
    suffix = randomUUID().replaceAll("-", "");
  await pool.query(
    'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
    [owner, "Recovery test", `recovery-${suffix}@example.com`],
  );
  const item = {
    version: 1 as const,
    id: randomUUID(),
    design: 1,
    language: "ta",
    origin: "basic",
    basic: { heading: "Original wording" },
    updatedAt: Date.now(),
  };
  await saveCart(pool, owner, { revision: 0, items: [item] });
  const record = {
    userId: owner,
    orderId: `order_${suffix}`,
    receipt: `recover_${suffix}`,
    mode: "test",
    currency: "INR",
    totals: { subtotal: 24900, discount: 0, tax: 4482, total: 29382 },
    details: {},
    items: [{ ...item, name: "Recovery invitation" }],
  };
  const hooks = commerceHooks(pool);
  assert.equal(await checkoutRecoveryOrder(pool, owner), null);
  await hooks.onOrder(record);
  assert.equal(await checkoutRecoveryOrder(pool, owner), record.orderId);
  assert.equal(await checkoutRecoveryOrder(pool, userId), null);
  await hooks.onReconciled(record, { status: "pending" });
  assert.equal(await checkoutRecoveryOrder(pool, owner), record.orderId);
  await saveCart(pool, owner, {
    revision: 1,
    items: [{ ...item, basic: { heading: "Changed wording" } }],
  });
  assert.equal(await checkoutRecoveryOrder(pool, owner), null);
  await saveCart(pool, owner, { revision: 2, items: [item] });
  assert.equal(await checkoutRecoveryOrder(pool, owner), record.orderId);
  await hooks.onReconciled(record, {
    status: "paid",
    payment: {
      id: `pay_${suffix}`,
      amount: 29382,
      currency: "INR",
      method: "upi",
      status: "captured",
    },
  });
  assert.equal(await checkoutRecoveryOrder(pool, owner), null);
});
