// Template translations end to end on an isolated database: background jobs
// (lock, retries, leases, failures), review saves (rules, approvals,
// conflicts), the audit trail and publishing approved languages.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import { publishTemplate } from "../../src/server/admin/publication";
import {
  startTemplate,
  putTemplatePart,
  completeTemplate,
} from "../../src/server/admin/templates";
import { digest, templateStorage } from "../../src/server/admin/storage";
import {
  latestJobs,
  requestTranslation,
  runTranslationJobs,
  type TranslatorFactory,
} from "../../src/server/admin/translation-jobs";
import {
  loadPrepared,
  languageStates,
  saveTranslation,
  type LanguageState,
} from "../../src/server/admin/translations";
import { derivedAssetBytes } from "../../src/server/admin/derived-assets";
import { storefrontCatalogue } from "../../src/server/commerce/catalogue";
import { TranslationServiceError } from "../../src/server/translation/ai-translate.mjs";

const config = backendConfig();
assert.equal(new URL(config.databaseURL).pathname, `/${testDatabaseName()}`);
process.env.VIZHA_TEST_TRANSLATOR = "true";
const pool = createPool(config),
  storage = templateStorage(config);
const ids: string[] = [];
after(async () => {
  for (const id of ids) await storage.remove(id);
  storage.close();
  await pool.end();
});

const text = (id: string, label: string, value: string, y: number) => ({
  id,
  type: "text",
  label,
  text: value,
  x: 20,
  y,
  w: 500,
  h: 60,
  font: "Manrope",
  size: 30,
  color: "#222222",
});
const document = {
  version: 1,
  design: 1,
  language: "ta",
  width: 600,
  height: 900,
  name: "Translation fixture",
  layers: [
    text("heading", "Ceremony heading", "திருமண அழைப்பிதழ்", 20),
    text("groom", "Groom name", "இளமாறன்", 100),
    text("date", "Wedding date", "14 மார்ச் 2027", 180),
    text("monogram", "English names", "ILAMARAN", 260),
  ],
  pages: [],
  fonts: [],
};

/** A prepared Tamil draft template and its admin. */
async function prepared() {
  const id = randomUUID(),
    userId = randomUUID();
  ids.push(id);
  const email = `${id}@example.invalid`;
  await pool.query(
    "INSERT INTO users(id,name,email,\"emailVerified\") VALUES($1,'Translation fixture',$2,true)",
    [userId, email],
  );
  const categoryId = (
    await pool.query("SELECT id FROM product_categories WHERE slug='wedding'")
  ).rows[0].id;
  const bytes = Buffer.alloc(42);
  bytes.write("8BPS");
  bytes.writeUInt16BE(1, 4);
  bytes.writeUInt16BE(3, 12);
  bytes.writeUInt32BE(600, 14);
  bytes.writeUInt32BE(900, 18);
  bytes.writeUInt16BE(8, 22);
  bytes.writeUInt16BE(3, 24);
  bytes.writeUInt32BE(ids.length + 1000, 38);
  await startTemplate(pool, userId, storage, {
    id,
    name: "Translation wedding " + id,
    price: "49.00",
    categoryId,
    filename: "source.psd",
    bytes: bytes.length,
  });
  await putTemplatePart(pool, userId, storage, id, 0, {
    base64: bytes.toString("base64"),
    sha256: digest(bytes),
  });
  const { productId } = await completeTemplate(pool, userId, storage, id);
  const revision = digest(Buffer.from(randomUUID()));
  await pool.query(
    "UPDATE admin_template_uploads SET preparation=$2 WHERE id=$1",
    [
      id,
      JSON.stringify({
        revision,
        sourceSha256: digest(bytes),
        preview: "/assets/test-preview.webp",
        document,
        assets: {},
      }),
    ],
  );
  return { id, productId, revision, actor: { id: userId, email } };
}
async function state(id: string, language: string) {
  const { preparation } = await loadPrepared(pool, id);
  return languageStates(preparation)[language] as LanguageState;
}
async function cover() {
  const bytes = await sharp({
    create: { width: 60, height: 90, channels: 3, background: "#fcf8f1" },
  })
    .webp()
    .toBuffer();
  return { sha256: digest(bytes), base64: bytes.toString("base64") };
}
/** Queues a job without starting a worker: each test drives the queue. */
const request = (
  t: { id: string; actor: { id: string; email: string } },
  language: string,
) => requestTranslation(pool, t.id, language, t.actor, { start: false });
const failing =
  (error: Error): TranslatorFactory =>
  () =>
  async () => {
    throw error;
  };
const events = async (id: string) =>
  (
    await pool.query(
      "SELECT language,action,actor FROM admin_template_events WHERE upload_id=$1 ORDER BY id",
      [id],
    )
  ).rows;

test("one job per language: a repeated request returns it; the worker stores the draft and records who asked", async () => {
  const t = await prepared();
  const first = await request(t, "hi");
  const again = await request(t, "hi");
  assert.equal(again.id, first.id);
  await runTranslationJobs(pool);
  const jobs = await latestJobs(pool, t.id);
  assert.equal(jobs.hi.state, "done");
  const hindi = await state(t.id, "hi");
  assert.equal(hindi.base, t.revision);
  assert.equal(hindi.approved, false);
  const byId = Object.fromEntries(hindi.rows.map((r) => [r.id, r]));
  assert.equal(byId.heading.method, "glossary");
  assert.equal(byId.date.text, "14 मार्च 2027");
  assert.equal(byId.monogram.method, "keep");
  assert.equal(byId.groom.method, "ai");
  assert.equal(hindi.layers.groom.font, "Translation Hindi Text");
  assert.equal(hindi.layers.monogram.font, "Manrope");
  assert.deepEqual(await events(t.id), [
    { language: "hi", action: "translated", actor: t.actor.id },
  ]);
  await assert.rejects(request(t, "ta"), {
    status: 400,
  });
});

test("temporary failures retry with backoff; no credits fails at once with a clear message", async () => {
  const t = await prepared();
  const job = await request(t, "te");
  await runTranslationJobs(
    pool,
    failing(new TranslationServiceError(503, "busy")),
  );
  let row = (
    await pool.query("SELECT * FROM admin_translation_jobs WHERE id=$1", [
      job.id,
    ])
  ).rows[0];
  assert.equal(row.state, "queued");
  assert.equal(row.attempts, 1);
  assert(row.available_at > new Date());
  assert.match(row.error, /tried again/);
  await pool.query(
    "UPDATE admin_translation_jobs SET available_at=now() WHERE id=$1",
    [job.id],
  );
  await runTranslationJobs(
    pool,
    failing(new TranslationServiceError(429, "You have no credits remaining.")),
  );
  row = (
    await pool.query("SELECT * FROM admin_translation_jobs WHERE id=$1", [
      job.id,
    ])
  ).rows[0];
  assert.equal(row.state, "failed");
  assert.equal(row.attempts, 2);
  assert.match(row.error, /no credits left/);
  assert.equal(await state(t.id, "te"), undefined);
  // A failed job frees the language for a new request.
  const next = await request(t, "te");
  assert.notEqual(next.id, job.id);
});

test("a job whose server stopped is claimed again after its lease; three attempts at most", async () => {
  const t = await prepared();
  const stale = await request(t, "kn");
  await pool.query(
    "UPDATE admin_translation_jobs SET state='running',attempts=1,lease_until=now()-interval '1 second' WHERE id=$1",
    [stale.id],
  );
  const dead = await request(t, "ml");
  await pool.query(
    "UPDATE admin_translation_jobs SET state='running',attempts=3,lease_until=now()-interval '1 second' WHERE id=$1",
    [dead.id],
  );
  await runTranslationJobs(pool);
  const jobs = await latestJobs(pool, t.id);
  assert.equal(jobs.kn.state, "done");
  assert.equal(jobs.kn.attempts, 2);
  assert.equal(jobs.ml.state, "failed");
  assert.match(jobs.ml.error!, /stopped unexpectedly/);
});

test("a template changed after the request is not overwritten", async () => {
  const t = await prepared();
  await request(t, "en");
  await pool.query(
    "UPDATE admin_template_uploads SET preparation=jsonb_set(preparation,'{revision}',to_jsonb($2::text)) WHERE id=$1",
    [t.id, digest(Buffer.from("re-prepared"))],
  );
  await runTranslationJobs(pool);
  const jobs = await latestJobs(pool, t.id);
  assert.equal(jobs.en.state, "failed");
  assert.match(jobs.en.error!, /template changed/);
});

test("saving enforces the rules, the edited version and approval with a card image; approvals are recorded", async () => {
  const t = await prepared();
  await request(t, "hi");
  await runTranslationJobs(pool);
  const draft = await state(t.id, "hi");
  const save = (overrides: object) =>
    saveTranslation(pool, storage, t.id, t.actor, {
      language: "hi",
      updatedAt: draft.updatedAt,
      layers: draft.layers,
      approved: false,
      ...overrides,
    });
  await assert.rejects(save({ updatedAt: "2000-01-01T00:00:00.000Z" }), {
    status: 409,
  });
  await assert.rejects(
    save({
      approved: true,
      cover: await cover(),
      layers: {
        ...draft.layers,
        date: { ...draft.layers.date, text: "15 मार्च 2027" },
      },
    }),
    (error: Error & { status?: number }) =>
      error.status === 422 && /Numbers differ/.test(error.message),
  );
  await assert.rejects(save({ approved: true }), { status: 400 });
  await assert.rejects(
    save({
      layers: { ...draft.layers, groom: { text: "x", font: "Comic Sans" } },
    }),
    { status: 422 },
  );
  const image = await cover();
  const approved = await save({ approved: true, cover: image });
  assert.deepEqual(approved.state.approvedBy, t.actor);
  assert(approved.state.approvedAt);
  assert.equal(
    approved.state.cover,
    `/assets/admin-templates/${t.id}/${image.sha256}.webp`,
  );
  // The card image is private until published.
  assert.equal(await derivedAssetBytes(pool, config, t.id, image.sha256), null);
  assert(await derivedAssetBytes(pool, config, t.id, image.sha256, true));
  // Saving over the approved version needs its new updatedAt.
  await assert.rejects(save({}), { status: 409 });
  const withdrawn = await saveTranslation(pool, storage, t.id, t.actor, {
    language: "hi",
    updatedAt: approved.state.updatedAt,
    layers: draft.layers,
    approved: false,
  });
  assert.equal(withdrawn.state.approvedBy, null);
  assert.deepEqual(
    (await events(t.id)).map((e) => e.action),
    ["translated", "approved", "withdrawn"],
  );
  // No save while the language is being translated again.
  await request(t, "hi");
  await assert.rejects(
    saveTranslation(pool, storage, t.id, t.actor, {
      language: "hi",
      updatedAt: withdrawn.state.updatedAt,
      layers: draft.layers,
      approved: false,
    }),
    { status: 409 },
  );
  await runTranslationJobs(pool);
});

test("the audit trail is append-only for the application", async () => {
  await assert.rejects(
    pool.query("UPDATE admin_template_events SET action='approved'"),
    /permission denied/,
  );
  await assert.rejects(
    pool.query("DELETE FROM admin_template_events"),
    /permission denied/,
  );
});

test("publishing adds only approved languages, with their card images, once", async () => {
  const t = await prepared();
  await request(t, "hi");
  await request(t, "en");
  await runTranslationJobs(pool);
  const hindi = await state(t.id, "hi");
  const image = await cover();
  await saveTranslation(pool, storage, t.id, t.actor, {
    language: "hi",
    updatedAt: hindi.updatedAt,
    layers: hindi.layers,
    approved: true,
    cover: image,
  });
  // English is translated but not approved: it cannot be published.
  await assert.rejects(
    publishTemplate(
      pool,
      t.id,
      t.revision,
      ["hi", "en"],
      config.origin,
      t.actor,
    ),
    { status: 409 },
  );
  // Simultaneous and repeated requests publish once and all succeed.
  const publish = () =>
    publishTemplate(pool, t.id, t.revision, ["hi"], config.origin, t.actor);
  await Promise.all([publish(), publish()]);
  await publish();
  const product = (
    await pool.query("SELECT metadata,status FROM products WHERE id=$1", [
      t.productId,
    ])
  ).rows[0];
  assert.equal(product.status, "active");
  assert.deepEqual(product.metadata.languages, ["ta", "hi"]);
  assert.deepEqual(product.metadata.languageImages, {
    ta: "/assets/test-preview.webp",
    hi: `/assets/admin-templates/${t.id}/${image.sha256}.webp`,
  });
  const revision = (
    await pool.query(
      "SELECT document FROM product_template_revisions WHERE product_id=$1",
      [t.productId],
    )
  ).rows;
  assert.equal(revision.length, 1);
  assert.deepEqual(Object.keys(revision[0].document.translations), ["hi"]);
  assert.deepEqual(revision[0].document.addedFonts, [
    "Translation Hindi Display",
    "Translation Hindi Text",
  ]);
  // The approved card image is now public.
  assert(await derivedAssetBytes(pool, config, t.id, image.sha256));
  const listed = (await storefrontCatalogue(pool)).products.find(
    (p) => p.catalogProductId === t.productId,
  )!;
  assert.equal(
    listed.images?.hi,
    `/assets/admin-templates/${t.id}/${image.sha256}.webp`,
  );
  assert.deepEqual(
    (await events(t.id)).filter((e) => e.action === "published"),
    [{ language: "hi", action: "published", actor: t.actor.id }],
  );
});

test("the database refuses an invalid language list", async () => {
  const t = await prepared();
  await pool.query(
    'UPDATE admin_template_uploads SET preparation=preparation||\'{"languages":["ta","xx"]}\' WHERE id=$1',
    [t.id],
  );
  await assert.rejects(
    pool.query("SELECT publish_admin_template($1,$2)", [t.id, t.revision]),
    /Invalid template languages/,
  );
});

test("the daily limit stops new translations", async () => {
  const t = await prepared();
  process.env.TRANSLATION_DAILY_JOB_LIMIT = "1";
  try {
    await assert.rejects(request(t, "ml"), {
      status: 429,
    });
  } finally {
    delete process.env.TRANSLATION_DAILY_JOB_LIMIT;
  }
});
