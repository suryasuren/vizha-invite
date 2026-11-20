import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { withDeliveryArchive } from "../../scripts/lib/delivery-archive.mjs";
import { deliveryArchiveConfig } from "../../src/server/delivery/archive-config.js";
import { privateDeliveryStore } from "../../src/server/delivery/archive-store.js";

assert.equal(process.env.VIZHA_HOSTED_DELIVERY_ACCEPTANCE, "true");
assert.equal(process.env.APP_ENV, "staging");
const readerConfig = deliveryArchiveConfig("staging", "reader");
const writerConfig = deliveryArchiveConfig("staging", "writer");
assert.equal(readerConfig.bucket, "vizha-private-deliveries-staging");
const client = (config) =>
  new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: config.credentials,
    forcePathStyle: true,
    maxAttempts: 1,
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
const reader = client(readerConfig),
  writer = client(writerConfig);
const readerStore = privateDeliveryStore(readerConfig),
  writerStore = privateDeliveryStore(writerConfig);
const id = randomUUID(),
  key = `invitations/${id}.zip`,
  probe = `invitations/${randomUUID()}-write-probe`;
const checks = [];
const report = {
  status: "INCOMPLETE",
  checkedAt: new Date().toISOString(),
  scope:
    "Actual private staging R2 using generated PNG fixtures only. No customer orders, payment calls, emails or application deployment. Signed URLs and credentials are never retained in this report.",
  checks,
};
let phase = "prepare",
  cleanup = false;
await mkdir("performance-results/hosted", { recursive: true });
await writeFile(
  "performance-results/hosted/delivery-storage.json",
  JSON.stringify(report, null, 2) + "\n",
);
const denied = async (operation) => {
  try {
    await operation();
    throw Error("Expected permission denial");
  } catch (error) {
    assert.equal(error?.$metadata?.httpStatusCode, 403);
  }
};
const options = () => ({ abortSignal: AbortSignal.timeout(30000) });
try {
  const image = await sharp(randomBytes(1440 * 1920 * 3), {
    raw: { width: 1440, height: 1920, channels: 3 },
  })
    .png()
    .toBuffer();
  const pages = [1, 2].map((number) => ({
    filename: `invitation-page-0${number}.png`,
    width: 1440,
    height: 1920,
    content: image.toString("base64"),
  }));
  assert(pages.reduce((n, p) => n + p.content.length, 0) > 18 * 1024 * 1024);
  const source = createHash("sha256")
    .update(JSON.stringify(pages))
    .digest("hex");
  let expected;
  phase = "conditional-publication";
  await withDeliveryArchive(pages, async (archive) => {
    expected = { bytes: archive.bytes, sha256: archive.sha256 };
    const published = await Promise.all([
      writerStore.publish(id, archive, source),
      writerStore.publish(id, archive, source),
    ]);
    assert.equal(published[0].bytes, archive.bytes);
    assert.equal(published[1].expiresAt, published[0].expiresAt);
    await writerStore.publish(id, archive, source);
    await assert.rejects(
      writerStore.publish(id, archive, "0".repeat(64)),
      /different pages/,
    );
  });
  checks.push({
    name: "Concurrent and repeated conditional publication preserves one immutable two-page archive",
    status: "PASS",
    ...expected,
  });
  phase = "credential-boundaries";
  await denied(() =>
    reader.send(
      new PutObjectCommand({
        Bucket: readerConfig.bucket,
        Key: probe,
        Body: "synthetic permission probe",
        IfNoneMatch: "*",
      }),
      options(),
    ),
  );
  for (const actor of [reader, writer])
    for (const bucket of [
      "vizha-assets-staging",
      "vizha-sources-staging",
      "vizha-customer-uploads-staging",
    ])
      await denied(() =>
        actor.send(
          new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 1 }),
          options(),
        ),
      );
  checks.push({
    name: "Reader cannot write; neither key can list any existing asset, source or customer-photo bucket",
    status: "PASS",
  });
  phase = "anonymous-access";
  const unsigned = await fetch(
    `${readerConfig.endpoint}/${readerConfig.bucket}/${key}`,
    {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    },
  );
  const unsignedStatus = unsigned.status;
  let unsignedCode = null;
  if (unsignedStatus === 400) {
    assert(Number(unsigned.headers.get("content-length") || 0) < 4096);
    let body = "";
    for await (const chunk of unsigned.body) {
      body += Buffer.from(chunk).toString("utf8");
      assert(Buffer.byteLength(body) < 4096);
    }
    unsignedCode = /<Code>([A-Za-z]+)<\/Code>/.exec(body)?.[1];
    assert.equal(unsignedCode, "InvalidArgument");
    assert(/authorization|authentication/i.test(body));
  } else {
    await unsigned.body?.cancel();
    assert.equal(unsignedStatus, 403);
  }
  checks.push({
    name: "Unsigned private object request is denied",
    status: "PASS",
    httpStatus: unsignedStatus,
    providerCode: unsignedCode,
  });
  phase = "signed-download";
  const issuedAt = Date.now();
  const url = await readerStore.download(id);
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(60000),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/zip");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.match(response.headers.get("content-disposition"), /^attachment;/);
  assert.equal(Number(response.headers.get("content-length")), expected.bytes);
  let bytes = 0;
  const hash = createHash("sha256");
  for await (const chunk of response.body) {
    bytes += chunk.length;
    assert(bytes <= expected.bytes);
    hash.update(chunk);
  }
  assert.equal(bytes, expected.bytes);
  assert.equal(hash.digest("hex"), expected.sha256);
  checks.push({
    name: "Actual signed download has private attachment headers and the exact original ZIP bytes",
    status: "PASS",
    bytes,
  });
  phase = "signature-expiry";
  console.log(
    JSON.stringify({
      phase,
      state: "waiting for the actual 60-second signature to expire",
      secretsDisplayed: false,
    }),
  );
  await delay(Math.max(0, issuedAt + 65000 - Date.now()));
  const expired = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(expired.status, 403);
  await expired.body?.cancel();
  checks.push({
    name: "The same signed GET is rejected after its real 60-second lifetime",
    status: "PASS",
  });
  report.status = "PASS";
} catch (error) {
  report.status = "FAIL";
  report.failure = {
    phase,
    kind: error?.name || "Error",
    httpStatus: error?.$metadata?.httpStatusCode || null,
    actualStatus:
      Number.isInteger(error?.actual) &&
      error.actual >= 100 &&
      error.actual <= 599
        ? error.actual
        : null,
  };
  process.exitCode = 1;
} finally {
  try {
    for (const fixture of [key, probe]) {
      await writer.send(
        new DeleteObjectCommand({ Bucket: writerConfig.bucket, Key: fixture }),
        options(),
      );
      try {
        await writer.send(
          new HeadObjectCommand({ Bucket: writerConfig.bucket, Key: fixture }),
          options(),
        );
        throw Error("Fixture remains");
      } catch (error) {
        assert.equal(error?.$metadata?.httpStatusCode, 404);
      }
    }
    cleanup = true;
  } catch {
    report.status = "FAIL";
    process.exitCode = 1;
  }
  report.cleanup = {
    generatedObjectsRemoved: cleanup,
    existingObjectsTouched: false,
  };
  reader.destroy();
  writer.destroy();
  readerStore.close();
  writerStore.close();
  await mkdir("performance-results/hosted", { recursive: true });
  await writeFile(
    "performance-results/hosted/delivery-storage.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report));
}
