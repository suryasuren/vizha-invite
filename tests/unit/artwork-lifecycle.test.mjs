import assert from "node:assert/strict";
import test from "node:test";
import initialize from "../../src/features/studio/controller/studio-artwork.js";

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function fixture(t) {
  const saved = new Map();
  const install = (name, value) => {
    saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value,
    });
  };
  t.after(() => {
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
  const catalogue = deferred(),
    decoded = deferred();
  const events = new Map(),
    elements = new Map(),
    notices = [],
    added = [];
  install("document", { createElement: () => ({ setAttribute() {} }) });
  install("localStorage", { getItem: () => "[]" });
  install(
    "Image",
    class {
      decode() {
        return decoded.promise;
      }
    },
  );
  let queries = 0;
  const scope = {
    disposed: false,
    querySelector(selector) {
      queries++;
      if (!elements.has(selector))
        elements.set(selector, { value: "", prepend() {} });
      return elements.get(selector);
    },
    listen(target, type, callback) {
      if (type === "click") events.set(type, callback);
    },
  };
  const services = { VizhaNetwork: { json: () => catalogue.promise } };
  initialize(scope, services);
  services.VizhaArtworkLibrary({
    message: (...args) => notices.push(args),
    add: (item) => added.push(item),
  });
  return {
    scope,
    catalogue,
    decoded,
    events,
    notices,
    added,
    queries: () => queries,
  };
}
for (const outcome of ["success", "failure"]) {
  test(`artwork library ignores late catalogue ${outcome} after navigation`, async (t) => {
    const f = fixture(t),
      before = f.queries();
    f.scope.disposed = true;
    if (outcome === "success") f.catalogue.resolve({ assets: [] });
    else f.catalogue.reject(new Error("Request cancelled"));
    await new Promise((done) => setImmediate(done));
    assert.equal(f.queries(), before);
    assert.deepEqual(f.notices, []);
  });
}
test("an artwork decode completing after navigation cannot add to the former document", async (t) => {
  const f = fixture(t);
  f.catalogue.resolve({
    assets: [
      {
        id: "lotus",
        name: "Lotus",
        category: "Motifs",
        collection: "hindu",
        src: "/assets/artwork/lotus.webp",
        thumbnail: "/assets/artwork/thumbs/lotus.webp",
        width: 100,
        height: 100,
      },
    ],
  });
  await new Promise((done) => setImmediate(done));
  const button = {
    dataset: { asset: "lotus", tool: "asset" },
    disabled: false,
  };
  const pending = f.events.get("click")({
    target: {
      closest: (selector) => (selector === "[data-asset]" ? button : null),
    },
  });
  assert.equal(button.disabled, true);
  f.scope.disposed = true;
  f.decoded.resolve();
  await pending;
  assert.deepEqual(f.added, []);
  assert.deepEqual(f.notices, []);
});
