import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, dirname, posix } from "node:path";
import groups from "../../src/lib/style-groups.json" with { type: "json" };
// Run at Next startup/build; CSS remains route-scoped and source files editable.
export function buildStyleBundles() {
  const root = resolve(import.meta.dirname, "../.."),
    manifest = {};
  for (const [name, files] of Object.entries(groups)) {
    const css = files
      .map((file) =>
        readFileSync(resolve(root, "public" + file), "utf8").replace(
          /url\(\s*(['"]?)([^'"\)]+)\1\s*\)/g,
          (all, quote, url) =>
            /^(?:data:|https?:|\/|#)/.test(url)
              ? all
              : `url("${posix.join(posix.dirname(file), url)}")`,
        ),
      )
      .join("\n");
    const hash = createHash("sha256").update(css).digest("hex").slice(0, 16);
    const href = `/assets/style-bundles/${name}-${hash}.css`;
    const target = resolve(root, "public" + href);
    mkdirSync(dirname(target), { recursive: true });
    if (!existsSync(target)) writeFileSync(target, css);
    manifest[files.join("|")] = [href];
  }
  const target = resolve(root, "src/lib/style-bundles.json"),
    body = JSON.stringify(manifest, null, 2) + "\n";
  if (!existsSync(target) || readFileSync(target, "utf8") !== body)
    writeFileSync(target, body);
}
