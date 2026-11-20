import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

// Use the project's compiler so this regression also runs on Node 20.
const source = await readFile(
  new URL("../../src/lib/route-styles.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { pendingRouteStyles } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);

function fakeBrowser(run, sheets = []) {
  const links = [];
  const saved = Object.fromEntries(
    ["document", "window", "location"].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  globalThis.document = {
    styleSheets: sheets,
    createElement: () => ({
      remove() {
        this.removed = true;
      },
    }),
    head: { append: (link) => links.push(link) },
  };
  globalThis.window = { setTimeout };
  globalThis.location = { origin: "http://localhost" };
  return Promise.resolve()
    .then(() => run(links))
    .finally(() => {
      for (const [key, descriptor] of Object.entries(saved)) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    });
}

test("server renders consistently receive an already-settled stylesheet promise", async () => {
  const first = pendingRouteStyles(["/server.css"]);
  assert(first instanceof Promise);
  await first;
  assert.equal(pendingRouteStyles(["/server.css"]), first);
});

test("the same full-route promise survives partial loading and the resolved retry", () =>
  fakeBrowser(async (links) => {
    const styles = ["/route-first.css", "/route-second.css"];
    const pending = pendingRouteStyles(styles);
    assert.equal(links.length, 2);
    assert.equal(pendingRouteStyles([...styles]), pending);
    links[0].onload();
    await Promise.resolve();
    assert.equal(pendingRouteStyles(styles), pending);
    links[1].onload();
    await pending;
    assert.equal(pendingRouteStyles(styles), pending);
    assert.equal(links.length, 2);
    assert(links.every((link) => link.removed));
  }));

test("already loaded styles do not create a new suspension or stylesheet request", () =>
  fakeBrowser(
    async (links) => {
      const pending = pendingRouteStyles(["/present.css"]);
      await pending;
      assert.equal(pendingRouteStyles(["/present.css"]), pending);
      assert.equal(links.length, 0);
    },
    [{ href: "http://localhost/present.css" }],
  ));

test("failed preloads settle without changing the promise or trapping navigation", () =>
  fakeBrowser(async (links) => {
    const pending = pendingRouteStyles(["/unavailable.css"]);
    links[0].onerror();
    await pending;
    assert.equal(pendingRouteStyles(["/unavailable.css"]), pending);
    assert.equal(links.length, 1);
  }));
