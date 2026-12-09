import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const moduleURL = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const source = await readFile(
  new URL("../../src/features/account/controller/account.js", import.meta.url),
  "utf8",
);

for (const outcome of ["success", "failure", "active"]) {
  test(
    outcome === "active"
      ? "saved design prices preserve paise without changing whole-rupee presentation"
      : `disposed account catalogue ignores late ${outcome}`,
    async (t) => {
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
      let resolve, reject;
      const promise = new Promise((yes, no) => {
        resolve = yes;
        reject = no;
      });
      const notices = [];
      install("__accountLifecycleFixture", { promise, notices });
      install("window", { location: { href: "http://localhost/account/" } });
      install("document", {
        documentElement: { dataset: {}, removeAttribute() {} },
      });
      install("location", { hash: "#saved" });
      install("localStorage", { getItem: () => "[1,2]" });
      const catalogue = moduleURL(
        "export const loadCatalogue = () => globalThis.__accountLifecycleFixture.promise; export const assetURL = value => value;",
      );
      const notifications = moduleURL(
        "export const notify = (...args) => globalThis.__accountLifecycleFixture.notices.push(args);",
      );
      const { default: initialize } = await import(
        moduleURL(
          source
            .replace(
              '"../../../lib/responsive-image.js"',
              JSON.stringify(
                new URL("../../src/lib/responsive-image.js", import.meta.url)
                  .href,
              ),
            )
            .replace(
              '"../../../lib/loading-skeleton.js"',
              JSON.stringify(
                new URL("../../src/lib/loading-skeleton.js", import.meta.url)
                  .href,
              ),
            )
            .replace(
              '"../../storefront/catalogue-client"',
              JSON.stringify(catalogue),
            )
            .replace('"@/lib/notifications"', JSON.stringify(notifications)),
        )
      );
      let queries = 0;
      const elements = new Map();
      const scope = {
        disposed: false,
        querySelector(selector) {
          queries++;
          if (!elements.has(selector))
            elements.set(selector, {
              scrollWidth: 0,
              clientWidth: 0,
              querySelector: () => ({}),
            });
          return elements.get(selector);
        },
        querySelectorAll: () => [],
        listen() {},
      };
      initialize(scope);
      const before = queries;
      scope.disposed = outcome !== "active";
      if (outcome !== "failure")
        resolve({
          products: [249.99, 249].map((price, i) => ({
            id: i + 1,
            name: "Invitation",
            languageLabel: "Tamil",
            image: "/assets/approved.webp",
            price,
          })),
        });
      else reject(new Error("Aborted account request"));
      await new Promise((done) => setImmediate(done));
      if (outcome === "active") {
        const html = elements.get("#saved-designs").innerHTML;
        assert(html.includes("₹249.99"), html);
        assert(html.includes("₹249</small>"));
        assert(!html.includes("₹250"));
      } else
        assert.equal(
          queries,
          before,
          "A disposed route must not read or rewrite its former DOM",
        );
      assert.deepEqual(notices, []);
    },
  );
}
