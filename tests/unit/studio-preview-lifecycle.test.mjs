import assert from "node:assert/strict";
import test from "node:test";
import { artworkPainted } from "../../src/features/studio/initialize-preview.js";
import { createDocumentModel } from "../../src/features/studio/controller/studio-document-model.js";

function fixture(t, count = 2) {
  const frames = new Map();
  const previous = [
    globalThis.requestAnimationFrame,
    globalThis.cancelAnimationFrame,
  ];
  globalThis.requestAnimationFrame = (callback) => {
    frames.set(1, callback);
    return 1;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  t.after(() => {
    for (const [index, name] of [
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ].entries()) {
      if (previous[index] === undefined) delete globalThis[name];
      else globalThis[name] = previous[index];
    }
  });
  class Image extends EventTarget {
    complete = false;
    listeners = new Set();
    addEventListener(type, callback, options) {
      this.listeners.add(type);
      super.addEventListener(type, callback, options);
    }
    removeEventListener(type, callback) {
      this.listeners.delete(type);
      super.removeEventListener(type, callback);
    }
  }
  const images = Array.from({ length: count }, () => new Image());
  const scope = {
    disposed: false,
    onDispose(fn) {
      this.cleanup = fn;
    },
  };
  return { frames, images, scope, wrap: { querySelectorAll: () => images } };
}

test("preview disposal settles without waiting for a frame and releases image listeners", async (t) => {
  const { wrap, scope, images, frames } = fixture(t);
  const pending = artworkPainted(wrap, scope);
  scope.disposed = true;
  scope.cleanup();
  await pending;
  assert(images.every((image) => image.listeners.size === 0));
  assert.equal(frames.size, 0);
});

test("preview deadline still applies when background-tab frames are suspended", async (t) => {
  const { wrap, scope, images, frames } = fixture(t, 1);
  const pending = artworkPainted(wrap, scope, 15);
  images[0].dispatchEvent(new Event("load"));
  assert.equal(frames.size, 1);
  await pending;
  assert.equal(frames.size, 0);
  assert.equal(images[0].listeners.size, 0);
});

test("each preview image settles once and successful artwork gets a paint opportunity", async (t) => {
  const { wrap, scope, images, frames } = fixture(t);
  const pending = artworkPainted(wrap, scope);
  images[0].dispatchEvent(new Event("load"));
  images[0].dispatchEvent(new Event("error"));
  assert.equal(frames.size, 0);
  images[1].dispatchEvent(new Event("error"));
  assert.equal(frames.size, 1);
  frames.get(1)();
  await pending;
  assert(images.every((image) => image.listeners.size === 0));
});

test("validated preview markup cannot turn draft image attributes into executable HTML", () => {
  const model = createDocumentModel();
  const doc = model.validate({
    version: 1,
    design: 1,
    language: '"><script>alert(1)</script>',
    width: "600;position:fixed",
    height: 900,
    background: "red;background:url(javascript:alert(1))",
    fonts: [
      { name: "</style><script>alert(1)</script>", src: "javascript:alert(1)" },
    ],
    layers: [
      {
        id: '" onclick="alert(1)',
        type: "image",
        label: '"><script>alert(1)</script>',
        src: 'data:image/png;base64,AA==" onerror="alert(1)',
        x: 0,
        y: 0,
        w: 600,
        h: 900,
      },
    ],
  });
  const html = model.markup(doc, true, { displayScale: 0.5 });
  assert(!html.includes("<script>"));
  assert(!html.includes('" onerror="'));
  assert(!html.includes('" onclick="'));
  assert(!html.includes("javascript:"));
  assert(html.includes("&quot; onerror=&quot;"));
  assert(html.includes('lang="en"'));
});
