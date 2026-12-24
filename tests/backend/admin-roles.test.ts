import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import { backend } from "../../src/server/runtime";
import { createAuthentication } from "../../src/server/auth/factory";
import { otpSender } from "../../src/server/auth/email";
import { handleAuth } from "../../src/server/auth/handler";
import { adminRoute } from "../../src/server/admin/route";
import {
  changeRole,
  listMembers,
  sendAdminInvitation,
} from "../../src/server/admin/roles";
import { requireAdmin } from "../../src/server/admin/authorization";
import { readOnly } from "../../src/features/admin/access";

const { config, pool } = backend();
assert.equal(new URL(config.databaseURL).pathname, `/${testDatabaseName()}`);
const owner = `owner-${randomUUID()}@example.invalid`;
const email = `editor-${randomUUID()}@example.invalid`;
process.env.STAGING_ADMIN_EMAILS = owner;
after(async () => {
  await pool.end();
});

async function signIn(address: string) {
  const authConfig = {
    ...config,
    emailKey: "fake",
    emailFrom: "test@example.invalid",
    emailAllowlist: [address],
  };
  let otp = "";
  const auth = createAuthentication(authConfig, pool, async (payload) => {
    otp = payload.otp;
  });
  const call = (path: string, body: unknown) =>
    handleAuth(
      new Request(`${config.origin}/api/auth/${path}/`, {
        method: "POST",
        headers: { Origin: config.origin, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      async () => ({ config: authConfig, pool, auth }),
    );
  assert.equal(
    (await call("email-otp/send-verification-otp", { email: address })).status,
    200,
  );
  const verified = await call("sign-in/email-otp", { email: address, otp });
  assert.equal(verified.status, 200);
  return verified.headers
    .getSetCookie()
    .map((v) => v.split(";")[0])
    .join("; ");
}

test("OTP sessions use only current delegated permissions, including on direct requests", async () => {
  const boss = await signIn(owner);
  const member = await signIn(email);
  const change = (body: unknown, cookie = boss, origin = config.origin) =>
    changeRole(
      new Request(config.origin + "/api/admin/roles/", {
        method: "POST",
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  const grant = {
    action: "invite",
    email: email.toUpperCase(),
    rights: readOnly,
  };
  const api = async (action: Parameters<typeof adminRoute>[0]) =>
    (
      await adminRoute(
        action,
        new Request(config.origin + "/api/admin/templates/", {
          method: "POST",
          headers: {
            cookie: member,
            origin: config.origin,
            "Content-Type": "application/json",
          },
          body: "{}",
        }),
        { params: Promise.resolve({ id: randomUUID() }) },
      )
    ).status;
  const current = async () =>
    (await listMembers(pool, [owner], 1)).members.find(
      (row) => row.email === email,
    )!;
  assert.equal(await api("session"), 403);
  assert.equal((await change(grant, "")).status, 401);
  assert.equal(
    (await change(grant, boss, "https://other.invalid")).status,
    403,
  );
  assert.equal((await change({ ...grant, email: owner })).status, 403);
  assert.equal(
    (await change({ ...grant, rights: { ...readOnly, owner: true } })).status,
    400,
  );
  const invited = await change(grant);
  assert.equal(invited.status, 200);
  assert(["restricted", "local"].includes((await invited.json()).delivery));
  assert.equal((await change(grant)).status, 409);
  assert.equal(await api("session"), 200);
  assert.equal(await api("list"), 200);
  const before = await current();
  const update = {
    action: "update",
    email,
    version: before.version,
    rights: { ...readOnly, upload: true },
  };
  assert.equal((await change(update, member)).status, 403);
  for (const action of [
    "start",
    "put",
    "complete",
    "prepare",
    "discard",
    "preview",
    "translations",
    "translation-status",
    "translate",
    "translation",
    "publish",
    "delete",
    "listing",
    "read",
  ] as const)
    assert.equal(await api(action), 403, action);
  assert.deepEqual(
    (await Promise.all([change(update), change(update)]))
      .map((r) => r.status)
      .sort(),
    [200, 409],
  );
  assert.equal(await api("put"), 400);
  assert.equal(await api("publish"), 403);
  assert.equal(await api("translation"), 403);
  assert.equal(
    (await change({ action: "revoke", email, version: before.version })).status,
    409,
  );
  for (const key of ["review", "publish"] as const) {
    assert.equal(
      (
        await change({
          ...update,
          version: (await current()).version,
          rights: { ...readOnly, [key]: true },
        })
      ).status,
      200,
    );
    assert.equal(await api("preview"), 409);
    assert.equal(await api("translation"), key === "review" ? 400 : 403);
    assert.equal(await api("publish"), key === "publish" ? 400 : 403);
    assert.equal(await api("start"), 403);
  }
  assert.equal(
    (
      await change({
        ...update,
        version: (await current()).version,
        rights: { upload: true, review: true, publish: true },
      })
    ).status,
    200,
  );
  await assert.rejects(requireAdmin(new Headers({ cookie: member })), {
    status: 403,
  });
  for (const action of ["delete", "listing", "read"] as const)
    assert.equal(await api(action), 403);
  const version = (await current()).version;
  assert.equal(
    (await change({ action: "revoke", version, email })).status,
    200,
  );
  assert.equal(await api("session"), 403);
  assert.equal(await api("list"), 403);
  assert.equal(await api("publish"), 403);
  const events = await pool.query(
    "SELECT action FROM admin_access_events WHERE email=$1 ORDER BY created_at",
    [email],
  );
  assert.deepEqual(
    events.rows.map((row) => row.action),
    ["invite", "update", "update", "update", "update", "revoke"],
  );
  await assert.rejects(
    pool.query("DELETE FROM admin_access_events WHERE false"),
    { code: "42501" },
  );
});

test("invitation mail respects staging restrictions, uses the configured origin and reports delivery failures", async () => {
  const mail = {
    ...config,
    local: false,
    origin: "https://site.example.invalid",
    emailKey: "mock",
    emailFrom: "test@example.invalid",
    emailAllowlist: [],
  };
  let calls = 0;
  const request: typeof fetch = async (_, options) => {
    calls++;
    const payload = JSON.parse(String(options?.body));
    assert.deepEqual(payload.to, [email]);
    assert.match(
      payload.text,
      /https:\/\/site.example.invalid\/admin\/login\//,
    );
    return Response.json({ id: "test" });
  };
  assert.equal(
    await sendAdminInvitation(
      { ...mail, emailFrom: "onboarding@resend.dev" },
      owner,
      randomUUID(),
      request,
    ),
    "restricted",
  );
  assert.equal(
    await sendAdminInvitation(
      { ...mail, local: true },
      email,
      randomUUID(),
      request,
    ),
    "local",
  );
  assert.equal(calls, 0);
  assert.equal(
    await sendAdminInvitation(mail, email, randomUUID(), request),
    "sent",
  );
  assert.equal(calls, 1);
  assert.equal(
    await sendAdminInvitation(
      mail,
      email,
      randomUUID(),
      async () => new Response(null, { status: 503 }),
    ),
    "unavailable",
  );
});

test("a saved role allows admin OTP delivery only for the granted address with a custom sender", async () => {
  const recipient = `member-${randomUUID()}@example.invalid`;
  const mail = {
    ...config,
    // Isolate this fixture's hashed loopback rate keys from other login tests.
    secret: randomUUID() + randomUUID(),
    emailKey: "mock",
    emailFrom: "auth@example.invalid",
    emailAllowlist: [owner],
  };
  const sent: string[] = [];
  const provider: typeof fetch = async (_url, options) => {
    const payload = JSON.parse(String(options?.body));
    sent.push(payload.to[0]);
    return Response.json({ id: "fixture" });
  };
  const sender = otpSender(mail, provider, pool);
  const auth = createAuthentication(mail, pool, sender);
  const send = (admin: boolean, settings = mail) =>
    handleAuth(
      new Request(
        config.origin + "/api/auth/email-otp/send-verification-otp/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: config.origin,
          },
          body: JSON.stringify({ email: recipient.toUpperCase(), admin }),
        },
      ),
      async () => ({ config: settings, auth, pool }),
    );
  assert.equal((await send(true)).status, 403);
  await pool.query("INSERT INTO admin_members(email,upload) VALUES($1,true)", [
    recipient,
  ]);
  try {
    assert.equal((await send(false)).status, 403);
    const restricted = await send(true, {
      ...mail,
      emailFrom: "Test <onboarding@resend.dev>",
    });
    assert.equal(restricted.status, 503);
    assert.equal((await restricted.json()).code, "EMAIL_TEST_RECIPIENT");
    assert.deepEqual(sent, []);
    assert.equal((await send(true)).status, 200);
    assert.deepEqual(sent, [recipient]);
    assert.equal((await send(true)).status, 429);
    assert.deepEqual(mail.emailAllowlist, [owner]);
  } finally {
    await pool.query("DELETE FROM admin_members WHERE email=$1", [recipient]);
  }
  assert.equal((await send(true)).status, 403);
  await assert.rejects(sender({ email: recipient, otp: "123456" }), {
    status: 403,
  });
  assert.deepEqual(sent, [recipient]);
});
