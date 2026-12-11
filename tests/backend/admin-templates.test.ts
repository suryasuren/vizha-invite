import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { backend } from "../../src/server/runtime";
import { createAuthentication } from "../../src/server/auth/factory";
import { handleAuth } from "../../src/server/auth/handler";
import { adminRoute } from "../../src/server/admin/route";
import { isAdmin } from "../../src/server/admin/authorization";
import { digest, type TemplateStorage } from "../../src/server/admin/storage";
import {
  startTemplate,
  putTemplatePart,
  completeTemplate,
  listTemplates,
  readTemplatePart,
  discardTemplate,
  priceInPaise,
  validatePSD,
} from "../../src/server/admin/templates";
import { TEMPLATE_CHUNK_BYTES } from "../../src/features/admin/contracts";

const config = backendConfig();
assert.equal(new URL(config.databaseURL).pathname, `/${testDatabaseName()}`);
const pool = createPool(config);
after(async () => {
  await pool.end();
  await backend().pool.end();
});
function psd(size = 43) {
  const bytes = Buffer.alloc(size);
  bytes.write("8BPS");
  bytes.writeUInt16BE(1, 4);
  bytes.writeUInt16BE(3, 12);
  bytes.writeUInt32BE(1, 14);
  bytes.writeUInt32BE(1, 18);
  bytes.writeUInt16BE(8, 22);
  bytes.writeUInt16BE(3, 24);
  return bytes;
}
async function fixture() {
  const userId = randomUUID(),
    categoryId = (
      await pool.query("SELECT id FROM product_categories WHERE slug='wedding'")
    ).rows[0].id;
  await pool.query(
    "INSERT INTO users(id,name,email,\"emailVerified\") VALUES($1,'Admin fixture',$2,true)",
    [userId, `${userId}@example.invalid`],
  );
  const files = new Map<string, Buffer>();
  const storage: TemplateStorage = {
    scope: "test-private",
    async put(id, part, bytes) {
      const key = `${id}/${part}`;
      if (files.has(key)) assert.equal(digest(files.get(key)!), digest(bytes));
      files.set(key, Buffer.from(bytes));
    },
    async read(id, part) {
      return files.get(`${id}/${part}`)!;
    },
    async putDerived(id, hash, bytes) {
      files.set(`${id}/derived/${hash}`, Buffer.from(bytes));
    },
    async readDerived(id, hash) {
      return files.get(`${id}/derived/${hash}`)!;
    },
    async remove(id) {
      for (const key of files.keys())
        if (key.startsWith(`${id}/`)) files.delete(key);
    },
    close() {},
  };
  const bytes = psd(TEMPLATE_CHUNK_BYTES + 43);
  const input = {
    id: randomUUID(),
    name: "Lotus Wedding",
    price: "249.99",
    categoryId,
    filename: "Lotus.psd",
    bytes: bytes.length,
  };
  const part = (n: number) => {
    const chunk = bytes.subarray(
      n * TEMPLATE_CHUNK_BYTES,
      (n + 1) * TEMPLATE_CHUNK_BYTES,
    );
    return { base64: chunk.toString("base64"), sha256: digest(chunk) };
  };
  return { userId, storage, files, bytes, input, part };
}
test("price conversion is exact and PSD header validation rejects disguised files", () => {
  assert.equal(priceInPaise("249.99"), 24999);
  assert.equal(priceInPaise("0.01"), 1);
  for (const value of ["0", "1.001", "-1", "1e3", "1000000.01", "NaN"])
    assert.throws(() => priceInPaise(value));
  validatePSD(psd());
  assert.throws(() => validatePSD(Buffer.from("not a Photoshop file")));
  const large = psd();
  large.writeUInt16BE(2, 4);
  assert.throws(() => validatePSD(large));
});
test("retry-safe upload, completion and download preserve private drafts and bytes", async () => {
  const f = await fixture();
  const starts = await Promise.all([
    startTemplate(pool, f.userId, f.storage, f.input),
    startTemplate(pool, f.userId, f.storage, f.input),
  ]);
  assert.equal(starts[0].id, starts[1].id);
  await assert.rejects(
    completeTemplate(pool, f.userId, f.storage, f.input.id),
    { status: 409 },
  );
  await assert.rejects(
    putTemplatePart(pool, randomUUID(), f.storage, f.input.id, 0, f.part(0)),
    { status: 404 },
  );
  await assert.rejects(
    putTemplatePart(pool, f.userId, f.storage, f.input.id, 0, {
      ...f.part(0),
      sha256: "0".repeat(64),
    }),
    { status: 400 },
  );
  await assert.rejects(
    putTemplatePart(pool, f.userId, f.storage, f.input.id, 3, f.part(0)),
    { status: 400 },
  );
  await putTemplatePart(pool, f.userId, f.storage, f.input.id, 0, f.part(0));
  await putTemplatePart(pool, f.userId, f.storage, f.input.id, 0, f.part(0));
  await assert.rejects(readTemplatePart(pool, f.storage, f.input.id, 0), {
    status: 404,
  });
  await putTemplatePart(pool, f.userId, f.storage, f.input.id, 1, f.part(1));
  const completed = await Promise.all([
    completeTemplate(pool, f.userId, f.storage, f.input.id),
    completeTemplate(pool, f.userId, f.storage, f.input.id),
  ]);
  assert.equal(completed[0].productId, completed[1].productId);
  const product = (
    await pool.query("SELECT code,status FROM products WHERE id=$1", [
      completed[0].productId,
    ])
  ).rows[0];
  assert.match(product.code, /^VI-01-\d{4}$/);
  assert.equal(product.status, "draft");
  const all = await listTemplates(
    pool,
    new URLSearchParams({ q: "Lotus" }),
    f.userId,
  );
  assert.equal(all.templates.length, 1);
  assert.equal(all.templates[0].unitAmount, 24999);
  assert.equal(all.pending.length, 0);
  assert.equal(
    (await readTemplatePart(pool, f.storage, f.input.id, 1)).base64,
    f.part(1).base64,
  );
  f.files.get(`${f.input.id}/1`)![0] ^= 1;
  await assert.rejects(
    readTemplatePart(pool, f.storage, f.input.id, 1),
    /integrity/,
  );
  await assert.rejects(discardTemplate(pool, f.userId, f.storage, f.input.id), {
    status: 409,
  });
  await assert.rejects(
    listTemplates(pool, new URLSearchParams("page=1&page=2"), f.userId),
    { status: 400 },
  );
});
test("pending upload quota, invalid category and discard remain enforced", async () => {
  const f = await fixture();
  await assert.rejects(
    startTemplate(pool, f.userId, f.storage, {
      ...f.input,
      categoryId: randomUUID(),
    }),
    { status: 400 },
  );
  const attempts = await Promise.allSettled(
    Array.from({ length: 4 }, () =>
      startTemplate(pool, f.userId, f.storage, {
        ...f.input,
        id: randomUUID(),
      }),
    ),
  );
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 3);
  const pending = (await listTemplates(pool, new URLSearchParams(), f.userId))
    .pending;
  assert.equal(pending.length, 3);
  const id = pending[0].id;
  await discardTemplate(pool, f.userId, f.storage, id);
  assert.equal(
    (await listTemplates(pool, new URLSearchParams(), f.userId)).pending.length,
    2,
  );
});
test("admin API rejects guests, regular accounts, revoked admins and cross-origin writes", async () => {
  const email = `${randomUUID()}@example.invalid`;
  let otp = "";
  const authConfig = {
    ...config,
    emailAllowlist: [email],
    emailKey: "mock",
    emailFrom: "Test <test@example.invalid>",
  };
  const auth = createAuthentication(authConfig, pool, async (data) => {
    otp = data.otp;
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
    (await call("email-otp/send-verification-otp", { email })).status,
    200,
  );
  const signed = await call("sign-in/email-otp", { email, otp });
  assert.equal(signed.status, 200);
  const cookie = signed.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  assert(cookie);
  const request = (method = "GET", origin = config.origin) =>
    new Request(`${config.origin}/api/admin/templates/`, {
      method,
      headers: {
        Cookie: cookie,
        Origin: origin,
        "Content-Type": "application/json",
      },
      ...(method === "GET" ? {} : { body: "{}" }),
    });
  assert.equal(
    (
      await adminRoute(
        "list",
        new Request(`${config.origin}/api/admin/templates/`),
      )
    ).status,
    401,
  );
  delete process.env.STAGING_ADMIN_EMAILS;
  assert.equal((await adminRoute("list", request())).status, 403);
  process.env.STAGING_ADMIN_EMAILS = email.toUpperCase();
  assert(isAdmin(email, "staging"));
  assert(!isAdmin(email, "production"));
  assert.equal((await adminRoute("list", request())).status, 200);
  assert.equal(
    (await adminRoute("start", request("POST", "https://attacker.invalid")))
      .status,
    403,
  );
  delete process.env.STAGING_ADMIN_EMAILS;
  assert.equal((await adminRoute("list", request())).status, 403);
});
