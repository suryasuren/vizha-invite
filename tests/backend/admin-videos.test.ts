import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import { checkoutCartItems, saveCart } from "../../src/server/commerce/cart";
import {
  storefrontCatalogue,
  storefrontSummary,
} from "../../src/server/commerce/catalogue";
import { videoOrderInput } from "../../src/server/commerce/video-wording";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { changeVideo, videoRoute } from "../../src/server/admin/videos";
import { digest, type TemplateStorage } from "../../src/server/admin/storage";
import { prepareLive, processVideo } from "../../src/server/admin/video-worker";
const config = backendConfig();
assert.equal(new URL(config.databaseURL).pathname, "/" + testDatabaseName());
const pool = createPool(config);
after(() => pool.end());
test("Private video draft intake, ownership, resume, checksum and cleanup", async () => {
  const user = randomUUID();
  await pool.query(
    'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
    [user, "Tester", user + "@example.invalid"],
  );
  const chunks = new Map<string, Buffer>();
  const store: TemplateStorage = {
    scope: "test:" + user,
    async put(id, n, data) {
      chunks.set(id + n, data);
    },
    async read(id, n) {
      return chunks.get(id + n)!;
    },
    async remove(id) {
      chunks.delete(id + 0);
    },
    async putDerived() {
      throw Error();
    },
    async readDerived() {
      throw Error();
    },
    close() {},
  };
  const bytes = Buffer.alloc(100);
  bytes.writeUInt32BE(0x504b0304);
  const start = {
    action: "start" as const,
    title: "Fixture",
    price: "199.99",
    bytes: 100,
    sha256: digest(Buffer.from("incorrect")),
  };
  const change = (input: Parameters<typeof changeVideo>[4]) =>
    changeVideo(pool, store, user, false, input);
  const { id } = await change(start);
  const part = {
    action: "part" as const,
    id,
    index: 0,
    sha256: digest(bytes),
    base64: bytes.toString("base64"),
  };
  await assert.rejects(change({ action: "finish", id }), /missing/);
  await assert.rejects(
    changeVideo(pool, store, randomUUID(), false, part),
    /not found/,
  );
  await assert.rejects(change({ ...part, sha256: start.sha256 }), /ZIP/);
  await change(part);
  await change(part);
  assert.deepEqual(await change(start), { id, parts: [0] });
  await change({ action: "finish", id });
  await change({ action: "finish", id });
  const runs = await Promise.all([
    processVideo(pool, store),
    processVideo(pool, store),
  ]);
  assert.equal(runs.filter(Boolean).length, 1);
  const draft = (
    await pool.query("SELECT * FROM admin_video_drafts WHERE id=$1", [id])
  ).rows[0];
  assert.equal(draft.state, "failed");
  assert.match(draft.error, /checksum/);
  assert.equal(draft.unit_amount, 19999);
  await change({ action: "discard", id });
  await processVideo(pool, store);
  assert.equal(chunks.size, 0);
  assert.equal(
    (await videoRoute(new Request(config.origin + "/api/admin/videos/")))
      .status,
    401,
  );
});

test(
  "Optional private ZIP to playable proof in an isolated database",
  { skip: !process.env.VIDEO_TEST_ZIP },
  async () => {
    const { readFile } = await import("node:fs/promises");
    const { VIDEO_PART } =
      await import("../../src/features/admin/video-contracts");
    const user = randomUUID();
    await pool.query(
      'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
      [user, "Test", user + "@example.invalid"],
    );
    const chunks = new Map<string, Buffer>();
    const store: TemplateStorage = {
      scope: "test:" + user,
      async put(id, n, data) {
        chunks.set(id + n, data);
      },
      async read(id, n) {
        return chunks.get(id + n)!;
      },
      async remove(id) {
        chunks.delete(id + 0);
      },
      async putDerived(id, hash, data) {
        chunks.set(id + hash, data);
      },
      async readDerived(id, hash) {
        return chunks.get(id + hash)!;
      },
      close() {},
    };
    const bytes = await readFile(process.env.VIDEO_TEST_ZIP!);
    const change = (input: Parameters<typeof changeVideo>[4]) =>
      changeVideo(pool, store, user, false, input);
    const { id } = await change({
      action: "start",
      title: "Second film",
      price: "899",
      bytes: bytes.length,
      sha256: digest(bytes),
    });
    for (let i = 0; i < bytes.length; i += VIDEO_PART) {
      const data = bytes.subarray(i, i + VIDEO_PART);
      await change({
        action: "part",
        id,
        index: i / VIDEO_PART,
        sha256: digest(data),
        base64: data.toString("base64"),
      });
    }
    await change({ action: "finish", id });
    await processVideo(pool, store);
    const draft = (
      await pool.query("SELECT * FROM admin_video_drafts WHERE id=$1", [id])
    ).rows[0];
    assert.equal(draft.state, "ready", draft.error || "worker retry scheduled");
    assert(draft.metadata.form.fields.length > 0);
    assert.equal(draft.metadata.clip.duration, 8);
    assert.equal(draft.metadata.clip.start, 0);
    assert.notDeepEqual(
      draft.metadata.clip.hashes,
      draft.metadata.sample.hashes,
    );
    const { changePublication } =
      await import("../../src/server/admin/video-publications");
    const reviewer = {
      review: true,
      publish: false,
      owner: false,
      upload: false,
    };
    const { frames, fps } = draft.metadata.form;
    const seconds = Math.floor(frames / fps);
    const selection = {
      action: "clip" as const,
      id,
      proof: draft.proof_id,
      publication: null,
      start: seconds >= 16 ? 8 : 4,
      duration: seconds >= 16 ? 8 : 6,
    };
    await assert.rejects(
      changePublication(pool, store, user, reviewer, {
        ...selection,
        start: seconds - selection.duration + 1,
      }),
      /ends within/,
    );
    await changePublication(pool, store, user, reviewer, selection);
    await assert.rejects(
      changePublication(pool, store, user, reviewer, selection),
      /changed/,
    );
    const claims = await Promise.all([
      processVideo(pool, store),
      processVideo(pool, store),
    ]);
    assert.equal(claims.filter(Boolean).length, 1);
    const changed = (
      await pool.query(
        "SELECT metadata,requested FROM admin_video_drafts WHERE id=$1",
        [id],
      )
    ).rows[0];
    assert.equal(changed.requested, null);
    assert.equal(changed.metadata.clip.duration, selection.duration);
    assert.equal(changed.metadata.clip.start, selection.start);
    assert.deepEqual(changed.metadata.sample, draft.metadata.sample);
    const sample = draft.metadata.sample;
    const first = await store.readDerived(draft.proof_id, sample.hashes[0]);
    assert.equal(first.toString("ascii", 4, 8), "ftyp");
    assert.equal(digest(first), sample.hashes[0]);
    assert.notEqual(sample.hashes[0], draft.proof_sha256[0]);
    const live = draft.metadata.live;
    assert.notEqual(live.id, draft.proof_id);
    assert.equal(chunks.get(live.id + 0)?.toString("ascii", 4, 8), "ftyp");
    const data = await store.readDerived(live.id, live.layout);
    assert.equal(digest(data), live.layout);
    const layout = JSON.parse(data.toString());
    assert.equal(layout.layers.length, draft.metadata.form.layers.length);
    assert(
      layout.sources.length &&
        !layout.fonts.some((font: object) => "path" in font),
    );
    await pool.query(
      "UPDATE admin_video_drafts SET metadata=metadata-'live' WHERE id=$1",
      [id],
    );
    await prepareLive(pool, store, id);
    await prepareLive(pool, store, id);
    const updated = (
      await pool.query("SELECT * FROM admin_video_drafts WHERE id=$1", [id])
    ).rows[0];
    assert.equal(updated.proof_id, draft.proof_id);
    assert.deepEqual(updated.metadata.form, draft.metadata.form);
    assert(updated.metadata.live.id !== live.id);
    assert.equal(
      chunks.get(draft.proof_id + 0)?.toString("ascii", 4, 8),
      "ftyp",
    );
    // Exercise the single-step reviewer/publisher action on the rendered proof.
    const sharp = (await import("sharp")).default;
    const cover = await sharp({
      create: { width: 360, height: 640, channels: 3, background: "navy" },
    })
      .jpeg()
      .toBuffer();
    const category = (
      await pool.query(
        "SELECT id FROM product_categories WHERE status='active' AND slug='wedding'",
      )
    ).rows[0].id;
    await changePublication(
      pool,
      store,
      user,
      { ...reviewer, publish: true },
      {
        action: "review",
        publish: true,
        rights: true,
        cover: cover.toString("base64"),
        category,
        id,
        proof: draft.proof_id,
      },
    );
    const { publicVideos } =
      await import("../../src/server/commerce/video-catalogue");
    const result = await publicVideos(pool, store.scope, 1);
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].seconds, seconds);
    assert.equal(result.items[0].price, 89900);
    assert(result.items[0].cartDesign >= 1000000);
  },
);

test("Video review, publication, limited public access and permanent URL withdrawal", async () => {
  const { changePublication } =
    await import("../../src/server/admin/video-publications");
  const { featuredVideos, publicVideos, publicVideoSample } =
    await import("../../src/server/commerce/video-catalogue");
  const { adminRequestSchemas } =
    await import("../../src/server/admin/contracts.js");
  const sharp = (await import("sharp")).default;
  const user = randomUUID(),
    id = randomUUID(),
    proof = randomUUID(),
    scope = "test:" + id;
  const category = (
    await pool.query(
      "SELECT id FROM product_categories WHERE status='active' AND slug='wedding'",
    )
  ).rows[0].id;
  await pool.query(
    'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
    [user, "Reviewer", user + "@example.invalid"],
  );
  const film = Buffer.from("watermarked sample");
  const excerpt = Buffer.from("short clip");
  const proxyId = randomUUID();
  const proxy = Buffer.from("marked editor proxy");
  const layout = Buffer.from(
    JSON.stringify({
      layers: [
        { id: "name", field: "couple" },
        { id: "intro", field: "greeting" },
      ],
      sources: [],
      fonts: [],
      titles: {},
      private: "hidden",
    }),
  );
  const objects = new Map<string, Buffer>();
  const store: TemplateStorage = {
    scope,
    async put() {
      throw Error();
    },
    async remove() {
      throw Error();
    },
    async read(key, n) {
      if (key === proxyId) {
        assert.equal(n, 0);
        return proxy;
      }
      assert.equal(key, proof);
      assert.equal(n, 0);
      return film;
    },
    async putDerived(key, hash, data) {
      objects.set(key + hash, data);
    },
    async readDerived(key, hash) {
      return objects.get(key + hash)!;
    },
    close() {},
  };
  await pool.query(
    `INSERT INTO admin_video_drafts(id,created_by,title,unit_amount,storage_scope,source_sha256,bytes,state,template_key,revision,metadata,proof_id,proof_bytes,proof_sha256)
 VALUES($1,$2,'Test film',15000,$3,$4,100,'ready','fixture',1,$5,$6,$7,$8)`,
    [
      id,
      user,
      scope,
      digest(film),
      {
        locale: "en-IN",
        form: {
          frames: 240,
          revision: 1,
          fps: 24,
          fields: [
            {
              id: "couple",
              label: "Names",
              group: "Couple",
              type: "text",
              required: true,
              sample: "hidden",
              value: "Approved names",
            },
            {
              id: "greeting",
              label: "Greeting",
              group: "Wording",
              type: "text",
              required: false,
              sample: "hidden",
              value: "hidden",
            },
          ],
          layers: [
            {
              id: "name",
              field: "couple",
              start: 0,
              resolved: "Approved names",
              override: false,
              replacement: null,
            },
            {
              id: "intro",
              field: "greeting",
              start: 24,
              resolved: "Join us",
              override: true,
              replacement: "Join us",
            },
          ],
        },
        private: "hidden",
        clip: {
          start: 0,
          duration: 8,
          hashes: [digest(excerpt)],
          size: excerpt.length,
        },
      },
      proof,
      film.length,
      JSON.stringify([digest(film)]),
    ],
  );
  const cover = (
    await sharp({
      create: { width: 360, height: 640, channels: 3, background: "red" },
    })
      .jpeg()
      .toBuffer()
  ).toString("base64");
  const review = {
    action: "review" as const,
    id,
    category,
    proof,
    cover,
    publish: false,
    rights: true as const,
  };
  const reviewer = {
    review: true,
    publish: false,
    owner: false,
    upload: false,
  };
  const publisher = { ...reviewer, review: false, publish: true };
  const owner = { ...reviewer, publish: true, owner: true };
  const sample = (key: string, suffix = "") =>
    publicVideoSample(
      pool,
      store,
      key,
      new Request("https://example.invalid/" + suffix, {
        headers: { range: "bytes=1-4" },
      }),
    );
  const render = () =>
    changeVideo(pool, store, user, true, {
      action: "proof",
      id,
      values: [],
      overrides: [],
    });
  assert(
    !adminRequestSchemas.adminVideoChange.safeParse({
      ...review,
      rights: false,
    }).success,
  );
  await assert.rejects(
    changePublication(pool, store, user, publisher, review),
    /permission/,
  );
  await assert.rejects(
    changePublication(pool, store, user, reviewer, {
      ...review,
      publish: true,
    }),
    /permission/,
  );
  await assert.rejects(
    changePublication(pool, store, user, reviewer, {
      ...review,
      proof: randomUUID(),
    }),
    /changed/,
  );
  await assert.rejects(
    changePublication(pool, store, user, reviewer, {
      ...review,
      cover: "test",
    }),
    /cover/,
  );
  await changePublication(pool, store, user, reviewer, review);
  const publication = (
    await pool.query(
      "SELECT id FROM admin_video_publications WHERE draft_id=$1",
      [id],
    )
  ).rows[0].id;
  assert.equal((await sample(publication)).status, 404);
  assert.equal((await sample(publication, "?editor=layout")).status, 404);
  assert.deepEqual(await featuredVideos(pool, scope), []);
  const publish = { action: "publish" as const, id, publication };
  // Use the same read-only catalogue role as the deployed application.
  const {
    rows: [rights],
  } = await pool.query(`
    SELECT has_function_privilege('public.sync_video_product(uuid)','EXECUTE') AS sync,
           has_sequence_privilege('video_product_design_id','USAGE') AS allocate,
           has_table_privilege('products','INSERT') AS create_product,
           has_table_privilege('product_variants','UPDATE') AS edit_price,
           has_table_privilege('product_types','UPDATE') AS edit_type`);
  assert.deepEqual(rights, {
    sync: true,
    allocate: false,
    create_product: false,
    edit_price: false,
    edit_type: false,
  });
  const sync = () =>
    pool.query("SELECT public.sync_video_product($1)", [publication]);
  await assert.rejects(sync(), { code: "P0002" }); // Reviewed, not published.
  const listing = async () =>
    (
      await pool.query(
        `SELECT p.legacy_design_id AS design, p.code, v.sku, p.status AS product, v.status AS variant, v.unit_amount AS price
       FROM products p JOIN product_variants v ON v.product_id=p.id AND v.is_default
      WHERE p.video_publication_id=$1`,
        [publication],
      )
    ).rows;
  assert.deepEqual(await listing(), []);
  await assert.rejects(
    changePublication(pool, store, user, reviewer, publish),
    /permission/,
  );
  await changePublication(pool, store, user, publisher, publish);
  await sync();
  await assert.rejects(render(), /Unpublish/);
  await store.putDerived(proof, digest(excerpt), excerpt);
  const { items } = await publicVideos(pool, scope, 1);
  assert.deepEqual(Object.keys(items[0]).sort(), [
    "cartDesign",
    "category",
    "id",
    "price",
    "seconds",
    "title",
  ]);
  assert.equal(items[0].seconds, 10);
  assert(items[0].cartDesign >= 1000000);
  assert.equal(items[0].price, 15000);
  assert.deepEqual(await listing(), [
    {
      design: items[0].cartDesign,
      code: "VI-03-0001",
      sku: "VI-03-0001-MP4",
      product: "active",
      variant: "active",
      price: 15000,
    },
  ]);
  const videoDesign = items[0].cartDesign;
  for (const cards of [
    await storefrontSummary(pool, 1),
    await storefrontCatalogue(pool),
  ]) {
    assert(!cards.products.some((product) => product.id === videoDesign));
    assert(!cards.featuredIds.includes(videoDesign));
    assert(!cards.homeFeaturedIds.includes(videoDesign));
  }
  const lookup = await storefrontCatalogue(pool, 1, [videoDesign], false);
  assert.equal(lookup.products[0].videoId, publication);
  assert.deepEqual(lookup.homeFeaturedIds, []);
  assert.deepEqual(await featuredVideos(pool, scope), [
    {
      id: publication,
      cartDesign: items[0].cartDesign,
      title: "Test film",
      seconds: 10,
      occasion: "wedding",
      total: 1,
    },
  ]);
  assert.deepEqual(await featuredVideos(pool, "different"), []);
  assert.equal((await publicVideos(pool, "different", 1)).items.length, 0);
  for (const key of [id, proof]) assert.equal((await sample(key)).status, 404);
  assert.equal((await sample(publication, "?asset=live")).status, 404);
  assert.equal((await sample(publication, "?editor=film")).status, 404);
  await store.putDerived(proxyId, digest(layout), layout);
  await pool.query(
    "UPDATE admin_video_drafts SET metadata=jsonb_set(metadata,'{live}',$2) WHERE id=$1",
    [
      id,
      {
        id: proxyId,
        layout: digest(layout),
        size: proxy.length,
        hashes: [digest(proxy)],
      },
    ],
  );
  for (const query of [
    "?editor=sample",
    "?editor=film&cover=1",
    "?editor=layout&editor=film",
  ]) {
    assert.equal((await sample(publication, query)).status, 404);
  }
  assert.equal((await sample(id, "?editor=film")).status, 404);
  const web = await sample(publication, "?editor=layout");
  assert.equal(web.status, 200);
  const payload = await web.json();
  assert.equal(payload.form.fields[0].value, "Approved names");
  assert.equal(payload.form.fields[1].value, "Join us");
  assert.equal(payload.layers[1].field, payload.form.fields[1].id);
  const videoItem = {
    version: 1,
    id: randomUUID(),
    design: items[0].cartDesign,
    language: "en",
    origin: "video",
    fontStyle: "template",
    videoId: publication,
    updatedAt: 1,
    fields: {
      couple: "Meera and Anand",
      [payload.form.fields[1].id]: "See you there",
    },
  };
  const cart = await saveCart(pool, user, { revision: 0, items: [videoItem] });
  const selected = await checkoutCartItems(pool, user, cart.items);
  const form = (
    await pool.query(
      "SELECT metadata->'form' AS form FROM admin_video_drafts WHERE id=$1",
      [id],
    )
  ).rows[0].form;
  assert.deepEqual(videoOrderInput(form, selected[0].fields), {
    values: { couple: "Meera and Anand" },
    overrides: { intro: "See you there" },
  });
  const incomplete = await saveCart(pool, user, {
    revision: cart.revision,
    items: [{ ...videoItem, fields: { couple: "" } }],
  });
  await assert.rejects(
    checkoutCartItems(pool, user, incomplete.items),
    /wording/,
  );
  assert.throws(
    () =>
      videoOrderInput(form, {
        ...videoItem.fields,
        "placement:name": "forged",
      }),
    /wording/,
  );
  assert.doesNotMatch(
    JSON.stringify(payload),
    new RegExp(["hidden", proof, proxyId, id].join("|")),
  );
  const watermarked = await sample(publication, "?editor=film");
  assert.equal(watermarked.status, 206);
  assert.equal(await watermarked.text(), "arke");
  const media = await sample(publication);
  assert.equal(media.status, 206);
  assert.equal(await media.text(), "hort");
  assert.equal(
    (await sample(publication, "?cover=1")).headers.get("content-type"),
    "image/webp",
  );
  const clean = Buffer.from("clean catalogue video");
  const poster = Buffer.from("approved poster");
  await store.putDerived(proof, digest(clean), clean);
  await store.putDerived(proof, digest(poster), poster);
  await pool.query(
    "UPDATE admin_video_drafts SET metadata=jsonb_set(metadata,'{sample}',$2) WHERE id=$1",
    [
      id,
      {
        size: clean.length,
        hashes: [digest(clean)],
        publication,
        cover: digest(poster),
      },
    ],
  );
  const clip = await sample(publication);
  assert.equal(clip.status, 206);
  assert.equal(
    clip.headers.get("content-range"),
    "bytes 1-4/" + excerpt.length,
  );
  assert.equal(await clip.text(), "hort");
  assert.equal(
    await (await sample(publication, "?cover=1")).text(),
    "approved poster",
  );
  assert.equal((await sample(publication, "?asset=sample")).status, 404);
  const selection = {
    action: "clip" as const,
    id,
    proof,
    publication,
    start: 2,
    duration: 7,
  };
  for (const duration of [4, 5.5, 11])
    assert(
      !adminRequestSchemas.adminVideoChange.safeParse({
        ...selection,
        duration,
      }).success,
    );
  await assert.rejects(
    changePublication(pool, store, user, reviewer, selection),
    /permission/,
  );
  await assert.rejects(
    changePublication(pool, store, user, reviewer, {
      ...selection,
      publication: null,
    }),
    /changed/,
  );
  await changePublication(pool, store, user, publisher, selection);
  assert.equal(await (await sample(publication)).text(), "hort");
  const withdraw = { action: "unpublish" as const, id, publication };
  await assert.rejects(
    changePublication(pool, store, user, publisher, withdraw),
    /permission/,
  );
  await changePublication(pool, store, user, owner, withdraw);
  assert.deepEqual(await listing(), [
    {
      design: items[0].cartDesign,
      code: "VI-03-0001",
      sku: "VI-03-0001-MP4",
      product: "archived",
      variant: "archived",
      price: 15000,
    },
  ]);
  assert.deepEqual(await featuredVideos(pool, scope), []);
  assert.equal((await sample(publication, "?cover=1")).status, 404);
  assert.equal((await sample(publication, "?editor=layout")).status, 404);
  assert.equal((await sample(publication, "?editor=film")).status, 404);
  await assert.rejects(
    changePublication(pool, store, user, owner, publish),
    /changed/,
  );
  await changePublication(pool, store, user, owner, {
    ...review,
    publish: true,
  });
  assert.equal((await sample(publication)).status, 404);
  const republished = (await publicVideos(pool, scope, 1)).items[0];
  const next = republished.id;
  assert.notEqual(republished.cartDesign, items[0].cartDesign);
  const replacement = await pool.query(
    "SELECT code FROM products WHERE video_publication_id=$1",
    [next],
  );
  assert.equal(replacement.rows[0].code, "VI-03-0002");
  assert.equal(republished.price, 15000);
  assert.notEqual(
    await (await sample(next, "?cover=1")).text(),
    "approved poster",
  );
  await changePublication(pool, store, user, owner, {
    ...withdraw,
    publication: next,
  });
  await changePublication(pool, store, user, reviewer, review);
  const pending = (
    await pool.query(
      "SELECT id FROM admin_video_publications WHERE draft_id=$1 AND withdrawn_at IS NULL",
      [id],
    )
  ).rows[0].id;
  await render();
  await assert.rejects(
    changePublication(pool, store, user, publisher, {
      ...publish,
      publication: pending,
    }),
    /changed/,
  );
});

test("Public sample verifies opening blocks before streaming and respects ranges", async () => {
  const { proofResponse, startupHashes } =
    await import("../../src/server/admin/video-media");
  const data = Buffer.alloc(400000, 55);
  data[131080] = 42;
  let closed = 0;
  const store = {
    async readDerived(
      _id: string,
      _hash: string,
      progress?: (bytes: Buffer) => void,
    ) {
      progress?.(data.subarray(0, 48000));
      progress?.(data.subarray(0, 140000));
      progress?.(data);
      return data;
    },
    close() {
      closed++;
    },
  } as TemplateStorage;
  const sample = {
    size: data.length,
    hashes: [digest(data)],
    startup: startupHashes(data),
  };
  const serve = (range: string) =>
    proofResponse(
      new Request("https://example.invalid/", { headers: { range } }),
      store,
      { proof_id: randomUUID(), proof_bytes: 0, proof_sha256: [] },
      sample,
    );
  for (const [start, end] of [
    [0, 1],
    [100, 140000],
    [135000, 399999],
    [0, 399999],
  ]) {
    const response = await serve("bytes=" + start + "-" + end);
    assert.deepEqual(
      Buffer.from(await response.arrayBuffer()),
      data.subarray(start, end + 1),
    );
  }
  sample.startup[0] = "invalid";
  await assert.rejects((await serve("bytes=0-")).arrayBuffer(), /checksum/);
  assert.equal(closed, 5);
});
