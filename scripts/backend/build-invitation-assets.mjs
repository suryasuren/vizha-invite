// Offline operator tool: Photoshop exports stay outside the public application.
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
const root = process.argv[2];
if (!root) throw Error("Pass the directory containing Photoshop layers.json.");
const out = path.resolve(root, "../web");
await fs.mkdir(out, { recursive: true });
const data = JSON.parse(
  (await fs.readFile(path.join(root, "layers.json"), "utf8")).replace(
    /^\uFEFF/,
    "",
  ),
);
const source = data.pages.sort((a, b) => a.name.localeCompare(b.name));
if (
  source.length !== 2 ||
  !source[0].name.includes("Cover") ||
  !source[1].name.includes("Details")
)
  throw Error("Expected Cover then Details artboards.");
const qrLinks = {
  "p2-layer-33": "https://maps.app.goo.gl/4SRTQ7qM1Th8YvxC6",
  "p2-layer-43": "https://maps.app.goo.gl/o1VTPDpZ9DouDzpZ6",
};
const pages = [];
for (const [i, p] of source.entries()) {
  const layers = [];
  for (const [n, l] of p.layers.entries()) {
    const id = `p${i + 1}-layer-${n}`;
    const layer = { ...l, id, sourceKey: id, rotation: 0, locked: false };
    if (l.type === "image") {
      await sharp(path.join(root, l.src))
        .webp({ lossless: l.w < 300 || l.h < 150, quality: 92, effort: 6 })
        .toFile(path.join(out, `${id}.webp`));
      layer.src = `${id}.webp`;
      if (qrLinks[id])
        layer.qr = {
          kind: "venue",
          value: qrLinks[id],
          color: "#502631",
          body: "square",
          frame: "square",
          ball: "square",
        };
    } else {
      layer.font = l.font.startsWith("Noto") ? "Invitation Tamil" : "Georgia";
      layer.weight = l.font.endsWith("-Bold")
        ? 700
        : l.font.endsWith("-SemiBold")
          ? 600
          : 400;
      layer.align = l.align.endsWith(".CENTER") ? "center" : "left";
      layer.psdBaseline = (l.baseline - l.y) / l.size;
      layer.psdInset =
        l.anchor - l.x - (layer.align === "center" ? l.w / 2 : 0);
      layer.leading = 1.35;
      layer.tracking = (l.tracking * l.size) / 1000;
      delete layer.anchor;
      delete layer.baseline;
    }
    layers.push(layer);
  }
  pages.push({
    version: 1,
    design: 1,
    language: "ta",
    width: p.width,
    height: p.height,
    background: "#f7f6ee",
    name: "Silk & Temple",
    pageId: `invitation-0001-page-${i + 1}`,
    pageOrder: i,
    pageName: i === 0 ? "Cover" : "Celebration details",
    layers,
  });
}
for (const name of ["cover", "details"])
  await sharp(path.join(root, `${name}.png`))
    .webp({ quality: 94, effort: 6 })
    .toFile(path.join(out, `${name}.webp`));
for (const weight of [400, 600, 700])
  await fs.copyFile(
    `tests/fixtures/invitation-legacy/tamil-${weight}.woff2`,
    path.join(out, `tamil-${weight}.woff2`),
  );
await fs.writeFile(
  path.join(out, "template.json"),
  JSON.stringify({ ...pages[0], pages: [pages[1]] }, null, 2),
);
console.log(
  JSON.stringify({
    pages: pages.map((p) => ({ name: p.pageName, layers: p.layers.length })),
    out,
  }),
);
