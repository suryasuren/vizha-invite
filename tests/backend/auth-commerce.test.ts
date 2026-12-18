import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { createAuthentication } from "../../src/server/auth/factory";
import { otpSender } from "../../src/server/auth/email";
import { handleAuth } from "../../src/server/auth/handler";
import { consumeRate, rateKey } from "../../src/server/auth/rate-limit";
import {
  limitOperation,
  requestPolicies,
  trustedClientAddress,
} from "../../src/server/request-limits";
import { getCart, saveCart } from "../../src/server/commerce/cart";
import {
  commerceHooks,
  checkoutRecoveryOrder,
  purchaseHistory,
} from "../../src/server/commerce/orders";
import { GET as cartGet, PUT as cartPut } from "../../src/app/api/cart/route";
import { GET as ordersGet } from "../../src/app/api/orders/route";
import { POST as profilePost } from "../../src/app/api/profile/route";
import { GET as sessionGet } from "../../src/app/api/session/route";
import { GET as paymentConfigGet } from "../../src/app/api/payments/config/route.js";
import { responseSchemas } from "../../src/server/api/contracts.js";
import { backend } from "../../src/server/runtime";
if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  new URL(process.env.STAGING_DATABASE_URL!).pathname !==
    "/" + testDatabaseName()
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
test("shared payment limits serialize concurrent attempts and reuse expired records", async () => {
  const key = rateKey(config.secret, `payment:${randomUUID()}:orders`);
  const attempts = await Promise.all(
    Array.from({ length: 8 }, () => consumeRate(pool, key, 3, 1)),
  );
  assert.equal(attempts.filter((result) => result.allowed).length, 1);
  assert(
    attempts
      .filter((result) => !result.allowed)
      .every((result) => result.retryAfter! >= 1 && result.retryAfter! <= 3),
  );
  await pool.query(
    "UPDATE request_limits SET expires_at=now()-interval '1 second' WHERE key=$1",
    [key],
  );
  assert.equal((await consumeRate(pool, key, 3, 1)).allowed, true);
  const records = await pool.query(
    "SELECT count FROM request_limits WHERE key=$1",
    [key],
  );
  assert.equal(records.rowCount, 1);
  assert.equal(records.rows[0].count, 1);
});
test("Retry-After uses current database time after an older transaction snapshot", async () => {
  const client = await pool.connect();
  const key = rateKey(config.secret, `clock-probe:${randomUUID()}`);
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_sleep(0.02)");
    await client.query(
      "INSERT INTO request_limits(key,count,expires_at) VALUES($1,1,clock_timestamp()+interval '3 seconds')",
      [key],
    );
    const staleClock = await client.query(
      "SELECT ceil(extract(epoch from (expires_at-now())))::int AS seconds FROM request_limits WHERE key=$1",
      [key],
    );
    assert.equal(staleClock.rows[0].seconds, 4);
    const result = await consumeRate(
      client as unknown as typeof pool,
      key,
      3,
      1,
    );
    assert.equal(result.allowed, false);
    assert(result.retryAfter! >= 1 && result.retryAfter! <= 3);
  } finally {
    try {
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  }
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
test("invalid authentication DTOs fail before delivery, verification or rate-state writes", async () => {
  const counts = () =>
    pool.query(
      "SELECT (SELECT count(*)::int FROM auth_verifications) AS verifications, (SELECT count(*)::int FROM request_limits) AS limits",
    );
  const before = (await counts()).rows;
  for (const email of [
    null,
    [],
    {},
    1,
    "invalid",
    "a".repeat(255) + "@example.com",
  ]) {
    for (const path of [
      "email-otp/send-verification-otp",
      "sign-in/email-otp",
    ]) {
      const response = await call(path, { email, otp: "123456" });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).code, "INVALID_EMAIL");
    }
  }
  for (const otp of [
    null,
    [],
    {},
    123456,
    "12345",
    "1234567",
    "１２３４５６",
    " 123456",
  ]) {
    const response = await call("sign-in/email-otp", { email: testEmail, otp });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "INVALID_OTP");
  }
  assert.deepEqual((await counts()).rows, before);
  assert.equal(deliveries.length, 0);
});
test("OTP is six digits, hashed, expires in five minutes; resend is rate-limited", async () => {
  await clearRate();
  assert.equal(
    (
      await call("email-otp/send-verification-otp", {
        email: ` ${testEmail.toUpperCase()} `,
      })
    ).status,
    200,
  );
  assert.match(deliveries[0].otp, /^\d{6}$/);
  assert.equal(deliveries[0].email, testEmail);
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
  const receipt = await hooks.onReconciled(record, state);
  assert.deepEqual(await hooks.onReconciled(record, state), receipt);
  await hooks.onReconciled(record, { status: "failed" });
  const history = await purchaseHistory(pool, userId);
  assert.equal(history.orders.length, 1);
  assert.deepEqual(receipt, {
    id: history.orders[0].id,
    status: "paid",
    paidAt: history.orders[0].paidAt,
    itemCount: 1,
  });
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
test("request limits ignore forged proxy headers and reject writes before mutation", async () => {
  const forged = new Request(config.origin, {
    headers: {
      "x-forwarded-for": "203.0.113.1",
      "x-real-ip": "203.0.113.2",
      "cf-connecting-ip": "203.0.113.3",
    },
  });
  assert.equal(trustedClientAddress(forged, false, ""), "unknown");
  assert.equal(trustedClientAddress(forged, false, "Bad Header!"), "unknown");
  assert.equal(
    trustedClientAddress(forged, true, "cf-connecting-ip"),
    "127.0.0.1",
  );
  assert.equal(
    trustedClientAddress(forged, false, "cf-connecting-ip"),
    "203.0.113.3",
  );
  for (const address of ["", "spoofed", "203.0.113.1, 203.0.113.2"])
    assert.equal(
      trustedClientAddress(
        new Request(config.origin, {
          headers: { "cf-connecting-ip": address },
        }),
        false,
        "cf-connecting-ip",
      ),
      "unknown",
    );
  await clearRate();
  const key = rateKey(
    config.secret,
    `${config.environment}:cart:write:${userId}`,
  );
  await pool.query(
    "INSERT INTO request_limits(key,count,expires_at) VALUES($1,$2,now()+interval '60 seconds')",
    [key, requestPolicies["cart:write"].maximum],
  );
  const before = await getCart(pool, userId);
  const response = await cartPut(
    new Request(`${config.origin}/api/cart/`, {
      method: "PUT",
      headers: { ...headers, Cookie: cookie },
      body: "malformed body",
    }),
  );
  assert.equal(response.status, 429);
  assert.equal((await response.json()).code, "RATE_LIMITED");
  assert(Number(response.headers.get("retry-after")) > 0);
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(await getCart(pool, userId), before);
  await limitOperation(pool, config, "cart:read", userId);
  await limitOperation(pool, config, "cart:write", "another-account");
  await pool.query(
    "UPDATE request_limits SET expires_at=now()-interval '1 second' WHERE key=$1",
    [key],
  );
  await limitOperation(pool, config, "cart:write", userId);
  await clearRate();
});
test("session renewal returns the renewed browser cookie with its server expiry", async () => {
  const original = await auth.api.getSession({
    headers: new Headers({ cookie }),
    query: { disableRefresh: true, disableCookieCache: true },
  });
  assert(original);
  const aged = await pool.query(
    `UPDATE auth_sessions SET "expiresAt"=now()+interval '5 days',
      "updatedAt"=now()-interval '2 days'
      WHERE "userId"=$1 AND id=$2 RETURNING id,"expiresAt"`,
    [userId, original.session.id],
  );
  assert.equal(aged.rowCount, 1);
  const protectedResponse = await cartGet(
    new Request(`${config.origin}/api/cart/`, { headers: { Cookie: cookie } }),
  );
  assert.equal(protectedResponse.status, 200);
  const paymentEnvironment = {
    RAZORPAY_MODE: "test",
    RAZORPAY_KEY_ID: "rzp_test_sessionregression",
    RAZORPAY_KEY_SECRET: "local-no-provider-access",
    PAYMENT_DATA_KEY: "ab".repeat(32),
    PAYMENT_STORE: "local",
  };
  const previousEnvironment = Object.fromEntries(
    Object.keys(paymentEnvironment).map((key) => [key, process.env[key]]),
  );
  try {
    Object.assign(process.env, paymentEnvironment);
    const paymentResponse = await paymentConfigGet(
      new Request(`${config.origin}/api/payments/config/`, {
        headers: { Cookie: cookie },
      }),
    );
    assert.equal(paymentResponse.status, 200);
    assert.equal(paymentResponse.headers.getSetCookie().length, 0);
  } finally {
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
  const afterRead = await pool.query(
    'SELECT "expiresAt" FROM auth_sessions WHERE id=$1',
    [original.session.id],
  );
  assert.deepEqual(
    afterRead.rows[0].expiresAt,
    aged.rows[0].expiresAt,
    "Authorization reads must not renew a session without forwarding its cookie",
  );
  const response = await sessionGet(
    new Request(`${config.origin}/api/session/`, {
      headers: { Cookie: cookie },
    }),
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.equal((await response.json()).user.id, userId);
  const renewed = await pool.query(
    'SELECT "expiresAt" FROM auth_sessions WHERE id=$1',
    [aged.rows[0].id],
  );
  assert(renewed.rows[0].expiresAt > aged.rows[0].expiresAt);
  const sessionCookie = response.headers
    .getSetCookie()
    .find((value) => value.includes("session_token="));
  assert(sessionCookie, "Server renewal must reach the browser cookie jar");
  assert.match(sessionCookie, /max-age=604800/i);
  assert.match(sessionCookie, /httponly/i);
  assert.match(sessionCookie, /samesite=lax/i);
  const repeated = await sessionGet(
    new Request(`${config.origin}/api/session/`, {
      headers: { Cookie: cookie },
    }),
  );
  assert.equal(repeated.status, 200);
  assert.equal(
    repeated.headers.getSetCookie().length,
    0,
    "A fresh session must not refresh its cookie on every read",
  );
});
test("logout revokes session and makes protected resources unavailable", async () => {
  const sessionResponse = await sessionGet(
    new Request(`${config.origin}/api/session/`, {
      headers: { Cookie: cookie },
    }),
  );
  assert.equal(sessionResponse.status, 200);
  const sessionBody = await sessionResponse.json();
  assert(responseSchemas.session.safeParse(sessionBody).success);
  assert.equal(sessionBody.user.id, userId);
  assert.equal(sessionBody.needsOnboarding, false);
  assert(!JSON.stringify(sessionBody).includes('"token"'));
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
  assert.deepEqual(
    await (
      await sessionGet(
        new Request(`${config.origin}/api/session/`, {
          headers: { Cookie: cookie },
        }),
      )
    ).json(),
    { user: null },
  );
  assert.equal((await call("sign-out", {}, cookie)).status, 200);
});
test("concurrent session renewal cannot recreate a revoked database session", async () => {
  await clearRate();
  assert.equal(
    (await call("email-otp/send-verification-otp", { email: testEmail }))
      .status,
    200,
  );
  const signed = await call("sign-in/email-otp", {
    email: testEmail,
    otp: deliveries.at(-1)!.otp,
  });
  assert.equal(signed.status, 200);
  const raceCookie = signed.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const original = await auth.api.getSession({
    headers: new Headers({ Cookie: raceCookie }),
    query: { disableRefresh: true, disableCookieCache: true },
  });
  assert(original);
  await pool.query(
    "UPDATE auth_sessions SET \"expiresAt\"=now()+interval '5 days' WHERE id=$1",
    [original.session.id],
  );
  const read = () =>
    sessionGet(
      new Request(`${config.origin}/api/session/`, {
        headers: { Cookie: raceCookie },
      }),
    );
  const pending = Array.from({ length: 8 }, read);
  const logout = await call("sign-out", {}, raceCookie);
  assert.equal(logout.status, 200);
  for (const response of await Promise.all(pending)) {
    assert.equal(
      response.status,
      200,
      "Overlapping reads may finish signed in or guest, never as an infrastructure error",
    );
    assert(responseSchemas.session.safeParse(await response.json()).success);
  }
  for (let i = 0; i < 3; i++)
    assert.deepEqual(await (await read()).json(), { user: null });
  assert.equal(
    (
      await pool.query("SELECT 1 FROM auth_sessions WHERE id=$1", [
        original.session.id,
      ])
    ).rowCount,
    0,
  );
});
test("expired database sessions are rejected on protected routes without cached-cookie access", async () => {
  await clearRate();
  assert.equal(
    (await call("email-otp/send-verification-otp", { email: testEmail }))
      .status,
    200,
  );
  const response = await call("sign-in/email-otp", {
    email: testEmail,
    otp: deliveries.at(-1)!.otp,
  });
  assert.equal(response.status, 200);
  const expiredCookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const before = await auth.api.getSession({
    headers: new Headers({ Cookie: expiredCookie }),
    query: { disableCookieCache: true },
  });
  assert(before);
  const remaining = new Date(before.session.expiresAt).getTime() - Date.now();
  assert(remaining > 6.9 * 86400000 && remaining <= 7 * 86400000);
  await pool.query(
    "UPDATE auth_sessions SET \"expiresAt\"=now()-interval '1 second' WHERE id=$1",
    [before.session.id],
  );
  const request = (path: string) =>
    new Request(`${config.origin}/api/${path}/`, {
      headers: { Cookie: expiredCookie },
    });
  assert.equal((await cartGet(request("cart"))).status, 401);
  assert.equal((await ordersGet(request("orders"))).status, 401);
  const expired = await sessionGet(request("session"));
  assert(
    expired.headers
      .getSetCookie()
      .some(
        (value) => value.includes("session_token=") && /max-age=0/i.test(value),
      ),
  );
  assert.deepEqual(await expired.json(), {
    user: null,
  });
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

test("OTP delivery requires a bounded valid provider acknowledgement", async () => {
  const email = `ack-${randomUUID()}@example.com`;
  const deliveryConfig = { ...config, emailAllowlist: [email] };
  const replies = [
    () => new Response("private provider response", { status: 200 }),
    () => Response.json({}),
    () => Response.json({ id: 123 }),
    () => Response.json({ id: "x".repeat(129) }),
    () => Response.json(null),
    () =>
      new Response('{"id":', {
        headers: { "Content-Type": "application/json" },
      }),
    () =>
      new Response(new Uint8Array([0xff, 0xfe]), {
        headers: { "Content-Type": "application/json" },
      }),
    () => Response.json({ id: "ok", private: "x".repeat(65536) }),
    () =>
      Response.json({ message: "private provider rejection" }, { status: 503 }),
  ];
  for (const reply of replies) {
    let calls = 0;
    const sender = otpSender(deliveryConfig, async () => {
      calls++;
      return reply();
    });
    await assert.rejects(sender({ email, otp: "123456" }), (error: unknown) => {
      assert(error instanceof Error);
      assert.equal((error as { code?: string }).code, "EMAIL_UNAVAILABLE");
      assert(!error.message.includes("private"));
      return true;
    });
    assert.equal(
      calls,
      1,
      "uncertain email delivery is not retried automatically",
    );
  }
  const accepted = otpSender(deliveryConfig, async (url, init) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(init?.redirect, "error");
    assert.equal(init?.cache, "no-store");
    return Response.json({ id: "valid-provider-ack" });
  });
  await accepted({ email, otp: "123456" });
});

test("OTP messages never follow provider redirects and recover without automatic replay", async () => {
  let redirect = true;
  let requests = 0;
  let forwarded = 0;
  const server = createServer((request, response) => {
    request.resume();
    if (request.url === "/unexpected") forwarded++;
    else requests++;
    if (redirect && request.url !== "/unexpected") {
      response.writeHead(307, { Location: "/unexpected" });
      response.end();
    } else {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end('{"id":"generated-acknowledgement"}');
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const address = server.address();
    assert(address && typeof address !== "string");
    const email = `redirect-${randomUUID()}@example.invalid`;
    const sender = otpSender(
      { ...config, emailAllowlist: [email] },
      async (url, init) => {
        assert.equal(url, "https://api.resend.com/emails");
        return fetch(`http://127.0.0.1:${address.port}/emails`, init);
      },
    );
    await assert.rejects(sender({ email, otp: "123456" }));
    assert.equal(requests, 1);
    assert.equal(forwarded, 0);
    redirect = false;
    await sender({ email, otp: "123456" });
    assert.equal(requests, 2);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
