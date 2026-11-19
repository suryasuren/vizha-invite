import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { chromium, firefox, webkit } from "playwright";
import { authenticateTestContext } from "../helpers/test-auth.ts";
import {
  responseSchemas,
  requestSchemas,
} from "../../src/server/api/contracts.js";

const origin = process.env.AUDIT_URL;
assert.equal(new URL(origin).hostname, "127.0.0.1");
assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
const png = new PNG({ width: 640, height: 640 });
let random = 123456789;
for (let index = 0; index < png.data.length; index++) {
  random ^= random << 13;
  random ^= random >>> 17;
  random ^= random << 5;
  png.data[index] = index % 4 === 3 ? 255 : random & 255;
}
const bytes = PNG.sync.write(png);
assert(bytes.length > 524288 && bytes.length <= 5242880);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const file = {
  name: "Acceptance photo.png",
  mimeType: "image/png",
  buffer: bytes,
};
const results = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  if (
    process.env.VIZHA_PHOTO_BROWSER &&
    process.env.VIZHA_PHOTO_BROWSER !== name
  )
    continue;
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  let phase = "guest";
  let currentPage;
  try {
    const guest = await browser.newContext();
    const guestPage = await guest.newPage();
    currentPage = guestPage;
    await guestPage.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        try {
          const request = put.apply(this, args);
          request.addEventListener("error", () => {
            window.photoStorageError = request.error?.name;
          });
          return request;
        } catch (error) {
          window.photoStorageError = error.name;
          throw error;
        }
      };
    });
    let guestCalls = 0;
    guestPage.on("request", (request) => {
      if (request.url().includes("/api/photo-uploads/")) guestCalls++;
    });
    await guestPage.goto(origin + "/studio/?design=1&language=ta");
    await guestPage.locator("[data-ready=true]").waitFor();
    await guestPage.locator('[data-tab="insert"]').click();
    await guestPage.locator('[data-tab="photos"]').click();
    await guestPage.locator("#image-upload").setInputFiles(file);
    await guestPage
      .locator("#upload-status")
      .filter({ hasText: "Original file saved on this device" })
      .waitFor();
    assert.equal(guestCalls, 0);
    await guestPage.reload();
    await guestPage.locator("[data-ready=true]").waitFor();
    await guestPage.locator('[data-tab="insert"]').click();
    await guestPage.locator('[data-tab="photos"]').click();
    await guestPage.locator("[data-use-photo]").waitFor();
    const guestLayers = await guestPage.evaluate(
      () =>
        window.VizhaEditor.getDoc().layers.filter((layer) => layer.photo)
          .length,
    );
    await guestPage.locator("[data-use-photo]").click();
    assert.equal(
      await guestPage.evaluate(
        () =>
          window.VizhaEditor.getDoc().layers.filter((layer) => layer.photo)
            .length,
      ),
      guestLayers + 1,
    );
    await guest.close();

    phase = "private save";
    const context = await browser.newContext();
    await authenticateTestContext(context, origin);
    const session = await (
      await context.request.get(origin + "/api/session/")
    ).json();
    let upload,
      loseFirst = true,
      sent = [],
      reads = 0;
    const chunks = new Map();
    await context.route("**/api/photo-uploads/**", async (route) => {
      const request = route.request(),
        path = new URL(request.url()).pathname;
      const json = async (schema, value) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "X-API-Version": "1", "Cache-Control": "no-store" },
          body: JSON.stringify(responseSchemas[schema].parse(value)),
        });
      const part = /\/chunks\/(\d)\/$/.exec(path)?.[1];
      if (part !== undefined && request.method() === "PUT") {
        const value = requestSchemas.photoChunk.parse(request.postDataJSON());
        const body = Buffer.from(value.base64, "base64");
        assert.equal(digest(body), value.sha256);
        chunks.set(Number(part), value);
        sent.push(Number(part));
        if (!upload.parts.includes(Number(part)))
          upload.parts.push(Number(part));
        if (loseFirst) {
          loseFirst = false;
          return route.abort("failed");
        }
        return json("photoUpload", { upload });
      }
      if (part !== undefined) {
        reads++;
        return json("photoChunk", chunks.get(Number(part)));
      }
      if (request.method() === "DELETE") {
        upload = undefined;
        chunks.clear();
        return json("auth", { ok: true });
      }
      if (request.method() === "PATCH") {
        Object.assign(
          upload,
          requestSchemas.photoLabels.parse(request.postDataJSON()),
        );
        return json("photoUpload", { upload });
      }
      if (path.endsWith("/complete/")) {
        const complete = Buffer.concat(
          [...chunks.keys()]
            .sort((a, b) => a - b)
            .map((key) => Buffer.from(chunks.get(key).base64, "base64")),
        );
        assert.equal(digest(complete), upload.sha256);
        upload.state = "complete";
        return json("photoUpload", { upload });
      }
      if (request.method() === "POST") {
        const input = requestSchemas.photoStart.parse(request.postDataJSON());
        upload ||= {
          ...input,
          id: randomUUID(),
          collection: "",
          state: "pending",
          parts: [],
          chunkBytes: 524288,
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
        };
        return json("photoUpload", { upload });
      }
      return json("photoUploads", {
        userId: session.user.id,
        uploads: upload ? [upload] : [],
      });
    });
    const page = await context.newPage();
    currentPage = page;
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(25000);
    const open = async () => {
      await page.goto(origin + "/studio/?design=1&language=ta");
      await page.locator("[data-ready=true]").waitFor();
      await page.locator('[data-tab="insert"]').click();
      await page.locator('[data-tab="photos"]').click();
      await page.waitForFunction(
        () => !document.querySelector("#upload-photo").disabled,
      );
    };
    await open();
    await page.locator("#image-upload").setInputFiles(file);
    await page
      .locator("#upload-status")
      .filter({ hasText: "Account saving is unfinished" })
      .waitFor();
    assert.equal(sent.length, 1);
    const count = await page.evaluate(
      () =>
        window.VizhaEditor.getDoc().layers.filter((layer) => layer.photo)
          .length,
    );
    phase = "resume";
    await page.locator("#image-upload").setInputFiles(file);
    await page.locator("#upload-status").filter({ hasText: "100%" }).waitFor();
    assert.equal(sent.length, Math.ceil(bytes.length / 524288));
    assert.equal(new Set(sent).size, sent.length);
    assert.equal(await page.locator(".upload-tile").count(), 1);
    assert.equal(
      await page.evaluate(
        () =>
          window.VizhaEditor.getDoc().layers.filter((layer) => layer.photo)
            .length,
      ),
      count,
    );
    phase = "labels and restore";
    await page.locator("[data-rename-photo]").click();
    await page.locator("#upload-new-name").fill("Saved memory");
    await page.locator("#upload-collection").fill("Family");
    await page.locator("#save-upload-name").click();
    await page.locator("#studio-dialog").waitFor({ state: "hidden" });
    await page.evaluate(() =>
      window.VizhaEditor.db("clear", undefined, "assets"),
    );
    await open();
    await page
      .locator(".upload-tile")
      .filter({ hasText: "Saved memory" })
      .waitFor();
    assert.equal(reads, Math.ceil(bytes.length / 524288));
    await page.locator("[data-use-photo]").click();
    const restored = await page.evaluate(() =>
      window.VizhaEditor.getDoc().layers.filter((layer) => layer.photo),
    );
    assert(restored.length > 0);
    phase = "remove";
    await page.locator("[data-remove-photo]").click();
    await page
      .locator("#upload-status")
      .filter({ hasText: "Removed from your account library" })
      .waitFor();
    assert.equal(await page.locator(".upload-tile").count(), 0);
    assert.equal(
      await page.evaluate(
        () =>
          window.VizhaEditor.getDoc().layers.filter((layer) => layer.photo)
            .length,
      ),
      restored.length,
    );
    assert.deepEqual(errors, []);
    results.push({
      browser: name,
      status: "PASS",
      guestLocalOnly: true,
      lostChunkAcknowledgementRecovered: true,
      duplicateCanvasLayerPrevented: true,
      privateRestoreAndLabels: true,
      removalPreservesCanvas: true,
      bytes: bytes.length,
      chunks: sent.length,
    });
    await context.close();
  } catch (error) {
    results.push({
      browser: name,
      status: "FAIL",
      phase,
      error: error.message,
      uploadStatus: await currentPage
        ?.locator("#upload-status")
        .textContent()
        .catch(() => null),
      storageError: await currentPage
        ?.evaluate(() => window.photoStorageError || null)
        .catch(() => null),
    });
  } finally {
    await browser.close();
  }
}
await mkdir("performance-results", { recursive: true });
const report = {
  status: results.every((row) => row.status === "PASS") ? "PASS" : "FAIL",
  scope:
    "Real local production browser bundle and authentication; photo transport fixture only. Actual private R2 and hosted ownership are accepted separately.",
  results,
};
await writeFile(
  "performance-results/photo-uploads.json",
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report));
if (report.status !== "PASS") process.exitCode = 1;
