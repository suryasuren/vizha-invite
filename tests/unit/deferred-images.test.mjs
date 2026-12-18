import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(
  new URL("../../src/lib/deferred-images.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { observeDeferredImages } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);

function fixture(t) {
  const originals = new Map();
  const install = (name, value) => {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value,
    });
  };
  t.after(() => {
    for (const [name, descriptor] of originals)
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
  });
  let intersect, mutate;
  const timers = new Map();
  let nextTimer = 0;
  install("setTimeout", (callback) => {
    timers.set(++nextTimer, callback);
    return nextTimer;
  });
  install("clearTimeout", (id) => timers.delete(id));
  install(
    "IntersectionObserver",
    class {
      constructor(callback) {
        intersect = callback;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  install(
    "MutationObserver",
    class {
      constructor(callback) {
        mutate = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  const image = new EventTarget();
  image.dataset = {
    deferredSrc: "/approved.webp",
    deferredSrcset: "/approved-small.webp 640w, /approved.webp 1200w",
  };
  image.nodeType = 1;
  image.matches = () => Boolean(image.dataset.deferredSrc);
  image.querySelectorAll = () => [];
  image.complete = false;
  image.attributes = new Set();
  image.setAttribute = (name) => image.attributes.add(name);
  image.removeAttribute = (name) => image.attributes.delete(name);
  image.hasAttribute = (name) => image.attributes.has(name);
  let attached = true;
  const root = { querySelectorAll: () => [image], contains: () => attached };
  const dispose = observeDeferredImages(root);
  const reveal = () => intersect([{ isIntersecting: true, target: image }]);
  return {
    image,
    timers,
    reveal,
    dispose,
    remove: () => {
      attached = false;
      mutate([{ removedNodes: [image], addedNodes: [] }]);
    },
  };
}

for (const outcome of ["load", "error"])
  test(`deferred media retains its placeholder until ${outcome}`, (t) => {
    const f = fixture(t);
    assert.equal(f.image.src, undefined);
    f.reveal();
    assert.equal(f.image.src, "/approved.webp");
    assert(f.image.srcset.includes("640w"));
    assert(f.image.hasAttribute("data-image-loading"));
    assert.equal(f.timers.size, 1);
    f.image.dispatchEvent(new Event(outcome));
    assert(!f.image.hasAttribute("data-image-loading"));
    assert.equal(f.timers.size, 0);
    f.dispose();
  });

test("stalled media stops shimmering and keeps its source for a late response", (t) => {
  const f = fixture(t);
  f.reveal();
  for (const timer of [...f.timers.values()]) timer();
  assert(!f.image.hasAttribute("data-image-loading"));
  assert.equal(f.image.src, "/approved.webp");
  assert.equal(f.timers.size, 0);
  f.dispose();
});

test("removed images and disposed routes release pending media work", (t) => {
  const f = fixture(t);
  f.reveal();
  f.remove();
  assert.equal(f.timers.size, 0);
  f.dispose();
  f.image.dataset.deferredSrc = "/must-not-start.webp";
  f.reveal();
  assert.equal(f.image.src, "/approved.webp");
  assert(!f.image.hasAttribute("data-image-loading"));
});

test("cached images do not retain a loading state", (t) => {
  const f = fixture(t);
  f.image.complete = true;
  f.reveal();
  assert.equal(f.timers.size, 0);
  assert(!f.image.hasAttribute("data-image-loading"));
  f.dispose();
});
