import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

const root = resolve(import.meta.dirname, "../..");
const assets = resolve(root, "public/assets");
const output = resolve(assets, "optimized");
const widths = [480, 640, 768, 960, 1200, 1536];
const encoding = (width) =>
  width <= 768 ? { quality: 50, effort: 5 } : { quality: 58, effort: 4 };
const digest = (data, settings = "") =>
  createHash("sha256").update(data).update(settings).digest("hex").slice(0, 16);

function writeChanged(path, body) {
  if (!existsSync(path) || readFileSync(path, "utf8") !== body)
    writeFileSync(path, body);
}

export async function buildStorefrontAssets() {
  mkdirSync(output, { recursive: true });
  const heroes = {};
  const fonts = {};
  // Encode once per source revision. A cold visitor never waits for an image optimizer.
  const settings = JSON.stringify([
    widths.map(encoding),
    sharp.versions.sharp,
    sharp.versions.heif,
  ]);
  for (const name of readdirSync(assets).sort()) {
    const match = /^hero-([a-z-]+)\.webp$/.exec(name);
    if (!match) continue;
    const source = readFileSync(resolve(assets, name));
    const prefix = `hero-${match[1]}-${digest(source, settings)}`;
    heroes[match[1]] = `/assets/optimized/${prefix}`;
    for (const width of widths) {
      const path = resolve(output, `${prefix}-${width}.avif`);
      if (!existsSync(path)) {
        const image = await sharp(source)
          .resize(width)
          .avif(encoding(width))
          .toBuffer();
        writeFileSync(path, image);
      }
    }
  }
  // Keep the original font sheet available to exports and legacy consumers.
  const css = readFileSync(resolve(assets, "fonts.css"), "utf8").replace(
    /\/assets\/fonts\/(latin-[\w-]+)\.woff2/g,
    (_, name) => {
      const source = readFileSync(resolve(assets, "fonts", name + ".woff2"));
      const file = `${name}-${digest(source)}.woff2`;
      if (!existsSync(resolve(output, file)))
        writeFileSync(resolve(output, file), source);
      return (fonts[name] = `/assets/optimized/${file}`);
    },
  );
  writeChanged(resolve(root, "src/app/fonts.generated.css"), css);
  writeChanged(
    resolve(root, "src/lib/storefront-assets.json"),
    JSON.stringify({ widths, heroes, fonts }, null, 2) + "\n",
  );
}
