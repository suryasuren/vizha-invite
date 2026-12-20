import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, dirname, posix } from "node:path";
import groups from "../../src/lib/style-groups.json" with { type: "json" };
import postcss from "postcss";
import cssnano from "next/dist/compiled/cssnano-simple/index.js";
export async function buildStyleBundles() {
  const root = resolve(import.meta.dirname, "../.."),
    manifest = {};
  for (const [name, files] of Object.entries(groups)) {
    const source = files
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
    const sheet = postcss.parse(source, { from: undefined });
    if (name === "home") {
      // SiteBody always renders data-page=home here. Preserve mixed selectors,
      // shared dialogs and all other routes' styles.
      sheet.walkRules((rule) => {
        if (
          rule.selectors.every((selector) =>
            /^body\[data-page=(?:collection|login|account)\]/.test(selector),
          )
        )
          rule.remove();
      });
    }
    const { css } = await postcss([
      cssnano({ colormin: false }, postcss),
    ]).process(sheet, { from: undefined });
    const hash = createHash("sha256").update(css).digest("hex").slice(0, 16);
    const href = `/assets/style-bundles/${name}-${hash}.css`;
    const target = resolve(root, "public" + href);
    mkdirSync(dirname(target), { recursive: true });
    if (!existsSync(target)) writeFileSync(target, css);
    manifest[files.join("|")] = [href];
  }
  const target = resolve(root, "src/lib/style-bundles.json"),
    body = JSON.stringify(manifest, null, 2) + "\n";
  if (existsSync(target)) {
    try {
      if (
        JSON.stringify(JSON.parse(readFileSync(target, "utf8"))) ===
        JSON.stringify(manifest)
      )
        return;
    } catch {}
  }
  writeFileSync(target, body);
}
