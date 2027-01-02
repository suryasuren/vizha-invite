import assert from "node:assert/strict";
import test from "node:test";
import { Readable } from "node:stream";
import { S3Client } from "@aws-sdk/client-s3";
import { privateDeliveryStore } from "../../src/server/delivery/archive-store.js";
import {
  deliveryArchiveConfig,
  deliveryArchiveCredentialStatus,
  deliveryStorageEndpoint,
} from "../../src/server/delivery/archive-config.js";

const id = "12345678-1234-1234-1234-123456789012";
const now = Date.parse("2026-11-20T00:00:00Z");
const source = "a".repeat(64);
const config = {
  endpoint: deliveryStorageEndpoint,
  bucket: "vizha-private-deliveries-staging",
};
const archive = {
  bytes: 4,
  sha256: "b".repeat(64),
  contentMD5: "CY9rzUYh03PK3k6DJie09g==",
  pages: 2,
  open: () => Readable.from([Buffer.from("test")]),
};
const absent = () =>
  Object.assign(Error("Not found"), { $metadata: { httpStatusCode: 404 } });
function fixture({ conflict = false, ambiguous = false } = {}) {
  let object = null;
  const writes = [];
  let signed;
  const client = {
    async send(command, { abortSignal }) {
      abortSignal.throwIfAborted();
      if (command.constructor.name === "HeadObjectCommand") {
        if (!object) throw absent();
        return structuredClone(object);
      }
      assert.equal(command.constructor.name, "PutObjectCommand");
      assert.equal(command.input.IfNoneMatch, "*");
      writes.push(command.input);
      for await (const unused of command.input.Body) assert(unused);
      object = {
        ContentLength: command.input.ContentLength,
        ContentType: command.input.ContentType,
        CacheControl: command.input.CacheControl,
        Metadata: command.input.Metadata,
      };
      if (ambiguous) throw Error("Connection ended before acknowledgment");
      if (conflict)
        throw Object.assign(Error("Already exists"), {
          $metadata: { httpStatusCode: 412 },
        });
      return {};
    },
    destroy() {},
  };
  const store = privateDeliveryStore(config, {
    client,
    now: () => now,
    sign: async (_, command, options) => {
      signed = { command: command.input, options };
      return `${config.endpoint}/${config.bucket}/${command.input.Key}?X-Amz-Signature=fixture`;
    },
  });
  return {
    store,
    writes,
    get object() {
      return object;
    },
    get signed() {
      return signed;
    },
  };
}

test("private publication is atomic, idempotent and signs only a short-lived attachment", async () => {
  const f = fixture();
  const result = await f.store.publish(id, archive, source);
  assert.equal(result.expiresAt, "2026-12-20T00:00:00.000Z");
  await f.store.publish(id, { ...archive, sha256: "c".repeat(64) }, source);
  assert.equal(
    f.writes.length,
    1,
    "A ZIP format upgrade cannot overwrite the original pages",
  );
  await assert.rejects(
    f.store.publish(id, archive, "d".repeat(64)),
    /different pages/,
  );
  assert.equal(f.writes.length, 1);
  const url = await f.store.download(id);
  assert(url.startsWith(config.endpoint));
  assert.equal(f.signed.options.expiresIn, 60);
  assert.equal(f.signed.command.ResponseCacheControl, "private, no-store");
  assert.match(f.signed.command.ResponseContentDisposition, /^attachment;/);
  f.object.Metadata["expires-at"] = new Date(now + 30000).toISOString();
  await f.store.download(id);
  assert.equal(f.signed.options.expiresIn, 30);
  f.object.Metadata["expires-at"] = new Date(now - 1).toISOString();
  await assert.rejects(f.store.download(id), /unavailable/);
});

test("conflicts are verified; ambiguous writes are never automatically replayed", async () => {
  const conflict = fixture({ conflict: true });
  await conflict.store.publish(id, archive, source);
  assert.equal(conflict.writes.length, 1);
  const ambiguous = fixture({ ambiguous: true });
  await assert.rejects(
    ambiguous.store.publish(id, archive, source),
    /acknowledgment/,
  );
  assert.equal(ambiguous.writes.length, 1);
  await ambiguous.store.publish(id, archive, source);
  assert.equal(
    ambiguous.writes.length,
    1,
    "A later durable retry observes the existing object",
  );
});

test("corrupt storage metadata, unknown objects and cancellation cannot yield a URL", async () => {
  const f = fixture();
  await assert.rejects(f.store.download(id), /unavailable/);
  await assert.rejects(f.store.download("../other"), /identity/);
  await assert.rejects(
    f.store.publish(id, archive, source, AbortSignal.abort()),
  );
  assert.equal(f.writes.length, 0);
  await f.store.publish(id, archive, source);
  const valid = structuredClone(f.object);
  for (const patch of [
    { ContentLength: 0 },
    { CacheControl: "public" },
    { ContentType: "text/html" },
    { Metadata: { ...valid.Metadata, "item-id": "foreign" } },
    { Metadata: { ...valid.Metadata, sha256: "broken" } },
    { Metadata: { ...valid.Metadata, pages: "13" } },
  ]) {
    Object.assign(f.object, valid, patch);
    await assert.rejects(f.store.download(id), /unavailable/);
    assert.equal(f.signed, undefined);
  }
});

test("delivery credentials fail closed and remain separated by role and environment", () => {
  const prefix = "STAGING_DELIVERY_ARCHIVE_";
  const env = {
    [prefix + "ENABLED"]: "true",
    [prefix + "READER_ACCESS_KEY_ID"]: "a".repeat(32),
    [prefix + "READER_SECRET_ACCESS_KEY"]: "b".repeat(64),
    [prefix + "READER_EXPIRES_AT"]: new Date(
      Date.now() + 86400000,
    ).toISOString(),
  };
  assert.equal(
    deliveryArchiveConfig("staging", "reader", env).bucket,
    config.bucket,
  );
  for (const patch of [
    { [prefix + "ENABLED"]: "false" },
    { [prefix + "READER_EXPIRES_AT"]: "2020-01-01" },
    { [prefix + "WRITER_ACCESS_KEY_ID"]: "a".repeat(32) },
    { PRODUCTION_DELIVERY_ARCHIVE_READER_ACCESS_KEY_ID: "a".repeat(32) },
    { NEXT_PUBLIC_DELIVERY_ARCHIVE_KEY: "private" },
  ])
    assert.throws(() =>
      deliveryArchiveConfig("staging", "reader", { ...env, ...patch }),
    );
  assert.throws(() => deliveryArchiveConfig("staging", "writer", env));
});

test("the actual AWS signer produces only a one-minute path-style R2 attachment URL", async () => {
  const client = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: "a".repeat(32),
      secretAccessKey: "b".repeat(64),
    },
    requestHandler: {
      async handle(request) {
        assert.equal(request.method, "HEAD");
        assert.equal(request.hostname, new URL(config.endpoint).hostname);
        return {
          response: {
            statusCode: 200,
            headers: {
              "content-length": "4",
              "content-type": "application/zip",
              "cache-control": "private, no-store",
              "x-amz-meta-format": "png-zip-v1",
              "x-amz-meta-item-id": id,
              "x-amz-meta-sha256": "b".repeat(64),
              "x-amz-meta-source-sha256": source,
              "x-amz-meta-pages": "2",
              "x-amz-meta-expires-at": "2026-12-20T00:00:00.000Z",
            },
            body: Readable.from([]),
          },
        };
      },
    },
  });
  const store = privateDeliveryStore(config, { client, now: () => now });
  try {
    const url = new URL(await store.download(id));
    assert.equal(url.origin, config.endpoint);
    assert.equal(url.pathname, `/${config.bucket}/invitations/${id}.zip`);
    assert.equal(url.searchParams.get("X-Amz-Expires"), "60");
    assert.equal(
      url.searchParams.get("response-cache-control"),
      "private, no-store",
    );
    assert.match(
      url.searchParams.get("response-content-disposition"),
      /^attachment;/,
    );
    assert.match(url.searchParams.get("X-Amz-Signature"), /^[a-f0-9]{64}$/);
  } finally {
    store.close();
  }
});

test("download-key monitoring warns before expiry without retaining credentials", () => {
  const env = {
    STAGING_DELIVERY_ARCHIVE_ENABLED: "true",
    STAGING_DELIVERY_ARCHIVE_READER_ACCESS_KEY_ID: "a".repeat(32),
    STAGING_DELIVERY_ARCHIVE_READER_SECRET_ACCESS_KEY: "b".repeat(64),
    STAGING_DELIVERY_ARCHIVE_READER_EXPIRES_AT: new Date(
      now + 8 * 86400000,
    ).toISOString(),
  };
  const healthy = deliveryArchiveCredentialStatus(
    "staging",
    "reader",
    env,
    now,
  );
  assert.equal(healthy.rotationDue, false);
  assert.equal(healthy.usable, true);
  assert(!JSON.stringify(healthy).includes("a".repeat(32)));
  assert(!JSON.stringify(healthy).includes("b".repeat(64)));
  assert.equal(
    deliveryArchiveCredentialStatus("staging", "reader", env, now + 86400000)
      .rotationDue,
    true,
  );
  assert.equal(
    deliveryArchiveCredentialStatus(
      "staging",
      "reader",
      env,
      now + 8 * 86400000,
    ).usable,
    false,
  );
  assert.equal(
    deliveryArchiveCredentialStatus("staging", "reader", {}, now).rotationDue,
    false,
  );
});

test("JPEG and PDF archives preserve their format and page count on retry", async () => {
  const f = fixture();
  const files = { ...archive, format: "jpeg-pdf-zip-v2" };
  await f.store.publish(id, files, source);
  await f.store.publish(id, files, source);
  assert.equal(f.writes.length, 1);
  assert.equal(f.object.Metadata.format, files.format);
  assert.equal(f.object.Metadata.pages, "2");
  assert.ok(await f.store.download(id));
  await assert.rejects(f.store.publish(id, archive, source), /different pages/);
});
