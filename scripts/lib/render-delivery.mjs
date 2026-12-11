import {
  websiteAsset,
  readWebsiteAsset,
} from "../../src/server/website-assets.js";
import { readFile, realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import sharp from "sharp";
import jsQR from "../../src/features/studio/vendor/jsQR.cjs";
import {
  deliveryDocument,
  orderedPages,
} from "../../src/server/delivery/prepare.js";
import { createHash } from "node:crypto";
import { databaseRenderAssets } from "./database-catalogue.mjs";

// Run in an isolated Chromium worker, not inside a web request.
// Only packaged shared assets, data URIs and checksum-verified database artwork are allowed.
/**
 * @param {import("playwright").Browser} browser
 * @param {unknown} document
 * @param {{basic?: boolean, offline?: boolean, templateDocument?: unknown, signal?: AbortSignal}} options
 */
export async function renderDelivery(
  browser,
  document,
  { basic = false, offline = false, templateDocument = document, signal } = {},
) {
  signal?.throwIfAborted();
  const normalized = deliveryDocument.validate(document);
  if (
    !normalized ||
    orderedPages(normalized).length !== orderedPages(document).length ||
    orderedPages(normalized).some(
      (page, i) =>
        page.layers.length !== orderedPages(document)[i].layers.length,
    )
  )
    throw Error("Invalid invitation layers; rendering stopped.");
  document = normalized;
  const root = await realpath(resolve("public"));
  const assets = offline
    ? new Map()
    : await databaseRenderAssets(document.design);
  signal?.throwIfAborted();
  // Export at the original document resolution, never the small on-screen preview.
  const context = await browser.newContext({
    deviceScaleFactor: 1,
    javaScriptEnabled: false,
    serviceWorkers: "block",
  });
  const cancel = () => {
    void context.close().catch(() => {});
  };
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) cancel();
  const failures = new Set();
  try {
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:") return route.continue();
      try {
        const asset =
          assets.get(url.href) ||
          (url.origin === "https://vizha-render.invalid"
            ? assets.get(url.pathname)
            : null);
        if (asset) {
          if (asset.bytes > 10 * 1024 * 1024) throw Error("Asset too large");
          if (asset.body) {
            await route.fulfill({
              status: 200,
              body: asset.body,
              contentType: asset.mimeType,
            });
            return;
          }
          const response = await fetch(asset.url, {
            signal: signal
              ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
              : AbortSignal.timeout(20000),
            redirect: "error",
          });
          if (!response.ok) throw Error("Storage unavailable");
          const chunks = [];
          let size = 0;
          for await (const chunk of response.body) {
            size += chunk.length;
            if (size > asset.bytes) throw Error("Asset size mismatch");
            chunks.push(chunk);
          }
          const body = Buffer.concat(chunks);
          if (createHash("sha256").update(body).digest("hex") !== asset.sha256)
            throw Error("Asset checksum mismatch");
          await route.fulfill({
            status: 200,
            body,
            contentType: asset.mimeType,
          });
          return;
        }
        if (
          offline &&
          url.origin === "https://vizha-render.invalid" &&
          /^\/assets\/invitations\/invitation-0001\/[\w.-]+$/.test(url.pathname)
        ) {
          const body = await readFile(
            resolve(
              "tests/fixtures/invitation-legacy",
              url.pathname.split("/").pop(),
            ),
          );
          await route.fulfill({
            status: 200,
            body,
            contentType: url.pathname.endsWith("woff2")
              ? "font/woff2"
              : "image/webp",
          });
          return;
        }
        if (
          url.origin !== "https://vizha-render.invalid" ||
          !url.pathname.startsWith("/assets/")
        )
          throw Error();
        const shared = websiteAsset(url.pathname);
        if (shared) {
          await route.fulfill({
            status: 200,
            body: await readWebsiteAsset(url.pathname, { signal }),
            contentType: shared.mimeType,
          });
          return;
        }
        const path = await realpath(
          resolve(root, "." + decodeURIComponent(url.pathname)),
        );
        if (!path.startsWith(root + sep + "assets" + sep)) throw Error();
        const body = await readFile(path);
        const ext = path.split(".").pop();
        await route.fulfill({
          status: 200,
          body,
          contentType:
            {
              css: "text/css",
              woff2: "font/woff2",
              woff: "font/woff",
              png: "image/png",
              webp: "image/webp",
              svg: "image/svg+xml",
              jpg: "image/jpeg",
            }[ext] || "application/octet-stream",
        });
      } catch {
        failures.add(url.pathname);
        if (!signal?.aborted) await route.abort();
      }
    });
    const tab = await context.newPage();
    const fonts = (
      await readFile(
        "src/features/personalization/imported-template.css",
        "utf8",
      )
    )
      .match(/@font-face\s*\{[^}]+\}/g)
      .join("\n");
    const source = templateDocument;
    const originals = new Map(
      orderedPages(source).flatMap((p) => p.layers.map((l) => [l.id, l.text])),
    );
    const results = [];
    for (const savedPage of orderedPages(document)) {
      signal?.throwIfAborted();
      const page = structuredClone(savedPage);
      // Avoid silently downscaling unusually large studio documents.
      if (page.width * page.height > 24000000)
        throw new Error(
          "Invitation page exceeds the high-resolution renderer limit.",
        );
      await tab.setViewportSize({
        width: Math.ceil(page.width),
        height: Math.ceil(page.height),
      });
      const html = (
        markup,
      ) => `<!doctype html><html><head><base href="https://vizha-render.invalid/"><link rel="stylesheet" href="/assets/fonts.css"><style>${fonts}
html,body{margin:0;padding:0;background:white}*{box-sizing:border-box}.studio-card{position:relative;container-type:inline-size;isolation:isolate;width:${page.width}px;overflow:hidden}.studio-object{position:absolute;transform-origin:center;box-sizing:border-box}.studio-object>span{display:block;width:100%;height:100%;white-space:pre-wrap;overflow-wrap:break-word}.studio-text-content{white-space:pre-wrap;overflow-wrap:break-word}.invitation-watermark{display:none!important}</style></head><body>${markup}</body></html>`;
      await tab.setContent(html(deliveryDocument.markup(page)), {
        waitUntil: "load",
      });
      await tab.evaluate(async (layers) => {
        await Promise.all(
          layers
            .filter((l) => l.type === "text" && !l.hidden)
            .map((l) =>
              document.fonts.load(
                `${l.italic ? "italic" : "normal"} ${l.weight} ${l.size}px "${l.font}"`,
                l.text || "A",
              ),
            ),
        );
        await document.fonts.ready;
      }, page.layers);
      // Same quick-editor fit calculation, using loaded browser fonts.
      if (basic) {
        page.layers = await tab.evaluate(
          ({ layers, originals }) => {
            const ctx = document.createElement("canvas").getContext("2d");
            for (const l of layers) {
              if (l.type !== "text" || l.text === originals[l.id]) continue;
              ctx.font = `${l.weight} ${l.size}px "${l.font}"`;
              const lines = l.text.split(/\r?\n/);
              const width = Math.max(
                1,
                ...lines.map((line) => ctx.measureText(line).width),
              );
              l.size = Math.max(
                6,
                l.size *
                  Math.min(
                    1,
                    l.w / width,
                    lines.length > 1
                      ? l.h / (l.size * l.leading * lines.length)
                      : 1,
                  ),
              );
            }
            return layers;
          },
          { layers: page.layers, originals: Object.fromEntries(originals) },
        );
        await tab.locator("body").evaluate((body, markup) => {
          body.innerHTML = markup;
        }, deliveryDocument.markup(page));
      }
      await tab.evaluate(async () => {
        await Promise.all([...document.images].map((img) => img.decode()));
        await document.fonts.ready;
        document
          .querySelectorAll(".invitation-watermark")
          .forEach((el) => el.remove());
      });
      if (failures.size)
        throw new Error(
          "An invitation image or font could not be loaded; delivery stopped.",
        );
      const capture = await tab
        .locator(".studio-card")
        .screenshot({ type: "png", animations: "disabled", scale: "device" });
      // Lossless compression: preserve every rendered pixel while reducing email size.
      const png = await sharp(capture)
        .removeAlpha()
        .png({ compressionLevel: 9, adaptiveFiltering: true })
        .toBuffer();
      const meta = await sharp(png).metadata();
      // Decode the actual delivered pixels, including blend modes/background.
      for (const qr of page.layers.filter((l) => l.qr && !l.hidden)) {
        const scale = meta.width / page.width,
          radians = (qr.rotation * Math.PI) / 180;
        const w =
          (Math.abs(qr.w * Math.cos(radians)) +
            Math.abs(qr.h * Math.sin(radians))) *
          scale;
        const h =
          (Math.abs(qr.w * Math.sin(radians)) +
            Math.abs(qr.h * Math.cos(radians))) *
          scale;
        const left = Math.max(
          0,
          Math.floor((qr.x + qr.w / 2) * scale - w / 2 - 20),
        );
        const top = Math.max(
          0,
          Math.floor((qr.y + qr.h / 2) * scale - h / 2 - 20),
        );
        const width = Math.min(meta.width - left, Math.ceil(w + 40));
        const height = Math.min(meta.height - top, Math.ceil(h + 40));
        if (width <= 0 || height <= 0)
          throw new Error("A venue QR code is outside its page.");
        const { data, info } = await sharp(png)
          .extract({ left, top, width, height })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const decoded = jsQR(
          new Uint8ClampedArray(data),
          info.width,
          info.height,
          { inversionAttempts: "attemptBoth" },
        );
        // For this product all venue QR codes are links. Other QR kinds still must scan.
        if (!decoded || (qr.qr.kind === "link" && decoded.data !== qr.qr.value))
          throw new Error(
            "A venue QR code cannot be scanned correctly in the final image.",
          );
      }
      results.push({
        pageId: page.pageId,
        png,
        width: meta.width,
        height: meta.height,
      });
    }
    signal?.throwIfAborted();
    return results;
  } finally {
    signal?.removeEventListener("abort", cancel);
    await context.close();
  }
}
