import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { PNG } from "pngjs";
import { chromium, firefox, webkit } from "playwright";

export async function hostedPhotoProbes(fixture, engineName = "chromium") {
  const origin = "https://vizha-readiness-1a7b6313.netlify.app";
  assert.equal(fixture.origin, origin);
  assert.equal(fixture.accounts.length, 2);
  for (const account of fixture.accounts)
    assert.match(
      account.email,
      /^acceptance-[a-f0-9-]{36}-[ab]@example\.invalid$/,
    );
  const engine = { chromium, firefox, webkit }[engineName];
  assert(engine);
  const report = {
    status: "RUNNING",
    origin,
    browser: engineName,
    checks: [],
    checkedAt: new Date().toISOString(),
  };
  const check = (name, condition) => {
    report.checks.push({ name, status: condition ? "PASS" : "FAIL" });
    assert(condition, name);
  };
  const png = new PNG({ width: 640, height: 640 });
  let random = 123456789;
  for (let i = 0; i < png.data.length; i++) {
    random ^= random << 13;
    random ^= random >>> 17;
    random ^= random << 5;
    png.data[i] = i % 4 === 3 ? 255 : random & 255;
  }
  const bytes = PNG.sync.write(png),
    digest = (data) => createHash("sha256").update(data).digest("hex");
  const file = {
    name: "Hosted acceptance.png",
    mimeType: "image/png",
    buffer: bytes,
  };
  const browser = await engine.launch();
  let phase = "authentication",
    uploadId;
  const owner = await browser.newContext(),
    stranger = await browser.newContext();
  const call = async (
    context,
    path,
    method = "GET",
    data,
    originHeader = origin,
  ) => {
    const response = await context.request.fetch(origin + path, {
      method,
      timeout: 30000,
      headers: {
        Accept: "application/json",
        ...(originHeader === null ? {} : { Origin: originHeader }),
      },
      ...(data === undefined ? {} : { data }),
    });
    return {
      status: response.status(),
      body: await response.json(),
      cache: response.headers()["cache-control"],
    };
  };
  try {
    for (const [index, context] of [owner, stranger].entries()) {
      check(
        `Fixture ${index + 1} signs in`,
        (
          await call(
            context,
            "/api/auth/sign-in/email-otp/",
            "POST",
            fixture.accounts[index],
          )
        ).status === 200,
      );
      check(
        `Fixture ${index + 1} completes profile`,
        (
          await call(context, "/api/profile/", "POST", {
            name: "Photo Acceptance",
            mobile: "9876543210",
            whatsappMobile: "9876543210",
            state: "Tamil Nadu",
          })
        ).status === 200,
      );
    }
    const guest = await browser.newContext();
    check(
      "Guest cannot list private originals",
      (await call(guest, "/api/photo-uploads/")).status === 401,
    );
    await guest.close();
    phase = "interrupted upload";
    const page = await owner.newPage();
    let loseFirst = true;
    const sent = [],
      progress = [];
    await page.addInitScript(() => {
      window.photoProgress = [];
      new MutationObserver(() => {
        const value = document.querySelector("#upload-status")?.textContent;
        if (value && window.photoProgress.at(-1) !== value)
          window.photoProgress.push(value);
      }).observe(document, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    });
    await page.route("**/api/photo-uploads/*/chunks/*/", async (route) => {
      const request = route.request();
      if (request.method() !== "PUT") return route.continue();
      sent.push(Number(new URL(request.url()).pathname.split("/").at(-2)));
      if (!loseFirst) return route.continue();
      loseFirst = false;
      const response = await route.fetch();
      assert.equal(
        response.status(),
        200,
        "Chunk committed before simulated lost response",
      );
      await route.abort("failed");
    });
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
      .waitFor({ timeout: 45000 });
    const pending = await call(owner, "/api/photo-uploads/");
    uploadId = pending.body.uploads[0]?.id;
    check(
      "Lost acknowledgement retains one server-confirmed chunk",
      pending.body.uploads.length === 1 &&
        pending.body.uploads[0].parts.join() === "0" &&
        pending.body.uploads[0].state === "pending",
    );
    const layers = () =>
      page.evaluate(
        () =>
          window.VizhaEditor.getDoc().layers.filter((layer) => layer.photo)
            .length,
      );
    const originalLayers = await layers();
    phase = "resume";
    await page.locator("#image-upload").setInputFiles(file);
    await page
      .locator("#upload-status")
      .filter({ hasText: "100%" })
      .waitFor({ timeout: 60000 });
    progress.push(...(await page.evaluate(() => window.photoProgress)));
    check(
      "Resume sends missing chunks only",
      sent.length === Math.ceil(bytes.length / 524288) &&
        new Set(sent).size === sent.length,
    );
    check(
      "Resume does not duplicate gallery or canvas",
      (await page.locator(".upload-tile").count()) === 1 &&
        (await layers()) === originalLayers,
    );
    check(
      "Progress is displayed before verified completion",
      progress.some((text) => /\b(?:[1-9]|[1-9][0-9])%/.test(text)) &&
        progress.some((text) => text.includes("100%")),
    );
    phase = "ownership and integrity";
    const path = `/api/photo-uploads/${uploadId}/`,
      chunk = bytes.subarray(0, 524288);
    for (const [suffix, method, data, expected] of [
      ["", "GET", undefined, 404],
      ["", "PATCH", { name: "Foreign", collection: "" }, 404],
      ["complete/", "POST", {}, 404],
      ["chunks/0/", "GET", undefined, 404],
      [
        "chunks/0/",
        "PUT",
        { base64: chunk.toString("base64"), sha256: digest(chunk) },
        404,
      ],
      ["", "DELETE", undefined, 200],
    ])
      check(
        `Other account denied ${method} ${suffix || "photo"}`,
        (await call(stranger, path + suffix, method, data)).status === expected,
      );
    check(
      "Other account has an empty library",
      (await call(stranger, "/api/photo-uploads/")).body.uploads.length === 0,
    );
    for (const header of [null, "https://untrusted.example"])
      check(
        `Mutation rejects ${header ? "foreign" : "missing"} Origin`,
        (
          await call(
            owner,
            path,
            "PATCH",
            { name: "Unsafe", collection: "" },
            header,
          )
        ).status === 403,
      );
    const saved = await call(owner, path);
    check(
      "Owner photo survives foreign deletion",
      saved.status === 200 &&
        saved.body.upload.state === "complete" &&
        /no-store/.test(saved.cache),
    );
    const restored = [];
    for (let part = 0; part < Math.ceil(bytes.length / 524288); part++) {
      const response = await call(owner, path + `chunks/${part}/`);
      assert.equal(response.status, 200);
      const data = Buffer.from(response.body.base64, "base64");
      assert.equal(digest(data), response.body.sha256);
      restored.push(data);
    }
    check(
      "R2 restored original matches SHA-256",
      digest(Buffer.concat(restored)) === digest(bytes),
    );
    phase = "rename and fresh restore";
    await page.locator("[data-rename-photo]").click();
    await page.locator("#upload-new-name").fill("Hosted memory");
    await page.locator("#upload-collection").fill("Acceptance");
    await page.locator("#save-upload-name").click();
    await page.locator("#studio-dialog").waitFor({ state: "hidden" });
    await page.evaluate(() =>
      window.VizhaEditor.db("clear", undefined, "assets"),
    );
    await open();
    await page
      .locator(".upload-tile")
      .filter({ hasText: "Hosted memory" })
      .waitFor({ timeout: 45000 });
    check(
      "Renamed private photo restores after local originals are cleared",
      await page
        .locator(".upload-tile img")
        .evaluateAll((images) =>
          images.every((image) => image.complete && image.naturalWidth > 0),
        ),
    );
    await page.locator("[data-use-photo]").click();
    const beforeRemoval = await layers();
    phase = "remove";
    await page.locator("[data-remove-photo]").click();
    await page
      .locator("#upload-status")
      .filter({ hasText: "Removed from your account library" })
      .waitFor({ timeout: 45000 });
    check(
      "Private removal keeps the current canvas",
      (await layers()) === beforeRemoval &&
        (await page.locator(".upload-tile").count()) === 0,
    );
    check(
      "Removed original is unavailable",
      (await call(owner, path + "chunks/0/")).status === 404,
    );
    report.bytes = bytes.length;
    report.chunks = sent.length;
    report.status = "PASS";
  } catch (error) {
    report.status = "FAIL";
    report.phase = phase;
    report.error =
      error.name === "AssertionError"
        ? error.message.slice(0, 250)
        : error.name;
  } finally {
    if (uploadId) {
      try {
        report.uploadRemoved =
          (await call(owner, `/api/photo-uploads/${uploadId}/`, "DELETE"))
            .status === 200;
      } catch {
        report.uploadRemoved = false;
      }
      if (!report.uploadRemoved) report.status = "FAIL";
    }
    await browser.close();
  }
  return report;
}
