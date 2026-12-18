import {
  requireScanner,
  scanPSD,
} from "../../src/server/admin/source-verification";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanupTemplates } from "../../src/server/admin/template-cleanup";
import { psdFixture } from "../../scripts/testing/psd-fixture";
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
  deleteTemplate,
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
  const bytes = psdFixture(512, 512);
  const input = {
    id: randomUUID(),
    name: "Lotus Wedding",
    price: "249.99",
    categoryId,
    filename: "Lotus.psd",
    bytes: bytes.length,
    sha256: digest(bytes),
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
  const path = process.env.PATH;
  try {
    process.env.PATH = "/nonexistent";
    assert.equal((await adminRoute("start", request("POST"))).status, 503);
  } finally {
    process.env.PATH = path;
  }
  delete process.env.STAGING_ADMIN_EMAILS;
  assert.equal((await adminRoute("list", request())).status, 403);
});

async function uploaded(bytes: Buffer, expected = digest(bytes)) {
  const f = await fixture();
  const input = { ...f.input, bytes: bytes.length, sha256: expected };
  await startTemplate(pool, f.userId, f.storage, input);
  for (let i = 0; i < Math.ceil(bytes.length / TEMPLATE_CHUNK_BYTES); i++) {
    const part = bytes.subarray(
      i * TEMPLATE_CHUNK_BYTES,
      (i + 1) * TEMPLATE_CHUNK_BYTES,
    );
    await putTemplatePart(pool, f.userId, f.storage, input.id, i, {
      sha256: digest(part),
      base64: part.toString("base64"),
    });
  }
  const complete = () => completeTemplate(pool, f.userId, f.storage, input.id);
  const pending = async () => {
    const r = (
      await pool.query(
        "SELECT state,verified_at,product_id FROM admin_template_uploads WHERE id=$1",
        [input.id],
      )
    ).rows[0];
    assert.deepEqual(r, {
      state: "uploading",
      verified_at: null,
      product_id: null,
    });
  };
  return { ...f, input, complete, pending };
}
test("malformed PSDs, forged signatures, missing hashes and oversized originals are denied", async () => {
  const f = await fixture();
  for (const bad of [
    { bytes: 314572801 },
    { sha256: undefined },
    { filename: "../art.psd" },
    { filename: "art.psd.exe" },
  ]) {
    await assert.rejects(
      startTemplate(pool, f.userId, f.storage, { ...f.input, ...bad }),
      { status: 400 },
    );
  }
  const header = psd();
  header[0] |= 128;
  assert.throws(() => validatePSD(header));
  const rle = psd();
  rle.writeUInt16BE(1, 38);
  for (const invalid of [psd(40), rle, psdFixture().subarray(0, -1)]) {
    const u = await uploaded(invalid);
    await assert.rejects(u.complete(), /damaged or unsupported/);
    await u.pending();
  }
});
test("stored corruption and incorrect client digest prevent draft creation, even with complete part metadata", async () => {
  const a = await uploaded(psdFixture(512, 512));
  a.files.get(a.input.id + "/1")![0] ^= 1;
  await assert.rejects(a.complete(), /integrity check/);
  await a.pending();
  const b = await uploaded(psdFixture(), "a".repeat(64));
  await assert.rejects(b.complete(), /differs from/);
  await b.pending();
  await assert.rejects(
    pool.query("SELECT finalize_admin_template($1,$2)", [b.input.id, b.userId]),
    /Upload incomplete/,
  );
});
test("identical sources cannot get separate drafts, and retired codes and file keys stay reserved", async () => {
  const bytes = psdFixture(),
    a = await uploaded(bytes),
    b = await uploaded(bytes);
  const product = await a.complete();
  const code = async (id: string | null) =>
    (await pool.query("SELECT code FROM products WHERE id=$1", [id])).rows[0]
      .code;
  const old = await code(product.productId);
  await assert.rejects(b.complete(), /already exists/);
  await b.pending();
  await assert.rejects(
    startTemplate(pool, a.userId, a.storage, { ...a.input, id: randomUUID() }),
    /already exists/,
  );
  await assert.rejects(discardTemplate(pool, a.userId, a.storage, a.input.id), {
    status: 409,
  });
  assert.equal((await a.complete()).productId, product.productId);
  await deleteTemplate(pool, a.storage, a.input.id, a.userId);
  await assert.rejects(
    startTemplate(pool, a.userId, a.storage, a.input),
    /discarded/,
  );
  const next = await code((await b.complete()).productId);
  assert(next > old);
  await assert.rejects(
    pool.query("DELETE FROM admin_template_codes"),
    /permission denied/,
  );
});
test("cleanup retries storage failure and retains recent uploads and completed drafts", async () => {
  const a = await uploaded(psdFixture()),
    b = await uploaded(psdFixture()),
    c = await uploaded(psdFixture());
  await c.complete();
  await pool.query(
    "UPDATE admin_template_uploads SET last_activity=now()-interval '8 days' WHERE id=ANY($1::uuid[])",
    [[a.input.id, c.input.id]],
  );
  assert.equal(
    await cleanupTemplates(pool, {
      ...a.storage,
      async remove() {
        throw Error("test offline");
      },
    }),
    1,
  );
  const state = async () =>
    (
      await pool.query(
        "SELECT attempts,cleaned_at FROM admin_template_cleanup WHERE id=$1",
        [a.input.id],
      )
    ).rows[0];
  assert.deepEqual(await state(), { attempts: 1, cleaned_at: null });
  await pool.query(
    "UPDATE admin_template_cleanup SET retry_at=now() WHERE id=$1",
    [a.input.id],
  );
  await cleanupTemplates(pool, a.storage);
  assert((await state()).cleaned_at);
  assert.equal(a.files.size, 0);
  await b.pending();
  assert((await readTemplatePart(pool, c.storage, c.input.id, 0)).sha256);
});
test("no scanner means no draft", async () => {
  const f = await uploaded(psdFixture());
  const old = process.env.PATH;
  try {
    process.env.PATH = "/nonexistent";
    await assert.rejects(requireScanner(), { status: 503 });
    await assert.rejects(f.complete(), { status: 503 });
    await f.pending();
  } finally {
    process.env.PATH = old;
  }
});
test("a cancellation during final verification cannot orphan a product", async () => {
  const f = await uploaded(psdFixture());
  const read = f.storage.read;
  f.storage.read = async (id, part) => {
    const bytes = await read(id, part);
    await discardTemplate(pool, f.userId, f.storage, id);
    return bytes;
  };
  await assert.rejects(f.complete(), { status: 404 });
  assert.equal(
    (
      await pool.query("SELECT id FROM admin_template_uploads WHERE id=$1", [
        f.input.id,
      ])
    ).rowCount,
    0,
  );
});
test("security scanner blocks a detection before any product is created", async () => {
  const bytes = psdFixture();
  bytes.write("EICAR-STANDARD-ANTIVIRUS-TEST-FILE", 80);
  // Simulate the scanner's exit code for the isolated harness. A real scanner
  // is tested separately with the standard harmless test file.
  const f = await uploaded(bytes);
  if (process.env.VIZHA_REAL_CLAMAV === "true") {
    await requireScanner();
    const path = await mkdtemp(join(tmpdir(), "vizha-av-"));
    try {
      const target = join(path, "source.psd");
      const sample = Buffer.from(
        "WDVPIVAlQEFQWzRcUFpYNTQoUF4pN0NDKTd9JEVJQ0FSLVNUQU5EQVJELUFOVElWSVJVUy1URVNULUZJTEUhJEgrSCo=",
        "base64",
      );
      await writeFile(target, sample, { mode: 0o600 });
      await assert.rejects(scanPSD(target, 30000), { status: 400 });
    } finally {
      await rm(path, { recursive: true, force: true });
    }
  } else await assert.rejects(f.complete(), { status: 400 });
  await f.pending();
});
