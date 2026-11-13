import fs from "node:fs/promises";
import sharp from "sharp";
import { fileURLToPath } from "node:url";
const base = new URL("./", import.meta.url);
const out = new URL(
  "../../../public/assets/invitations/invitation-0001/",
  import.meta.url,
);
const data = JSON.parse(
  (await fs.readFile(new URL("layers.json", base), "utf8")).replace(
    /^\uFEFF/,
    "",
  ),
);
const qrLinks = {
  "p2-layer-33": "https://maps.app.goo.gl/4SRTQ7qM1Th8YvxC6",
  "p2-layer-43": "https://maps.app.goo.gl/o1VTPDpZ9DouDzpZ6",
};
const labels = {
  "p2-layer-27": "Wedding date",
  "p1-layer-12": "Invitation heading",
  "p1-layer-13": "Opening line",
  "p1-layer-14": "Groom’s name",
  "p1-layer-15": "Joining symbol",
  "p1-layer-16": "Bride’s name",
  "p1-layer-17": "Date label",
  "p1-layer-18": "Celebration dates",
  "p1-layer-19": "Wedding label",
  "p1-layer-20": "Wedding venue",
  "p1-layer-21": "Reception label",
  "p1-layer-22": "Reception venue",
};
const pages = [];
for (const [index, page] of data.pages.entries()) {
  const layers = [];
  for (const l of page.layers) {
    const layer = {
      ...l,
      label: labels[l.id] || l.label,
      sourceKey: l.id,
      rotation: 0,
      locked: false,
    };
    if (l.type === "image") {
      const filename = l.id + ".webp";
      await sharp(fileURLToPath(new URL(l.src, base)))
        .webp({ lossless: l.w < 300 || l.h < 150, quality: 92, effort: 6 })
        .toFile(fileURLToPath(new URL(filename, out)));
      layer.src = "/assets/invitations/invitation-0001/" + filename;
      if (qrLinks[l.id])
        layer.qr = {
          kind: "venue",
          value: qrLinks[l.id],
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
    width: page.width,
    height: page.height,
    background: "#f7f6ee",
    name: "Silk & Temple",
    pageId: "invitation-0001-page-" + (index + 1),
    pageOrder: index,
    pageName: index === 0 ? "Cover" : "Celebration details",
    layers,
  });
}
await fs.writeFile(
  new URL("template.json", out),
  JSON.stringify({ ...pages[0], pages: [pages[1]] }, null, 2) + "\n",
);
console.log(
  "Created web template with",
  pages.map((p) => p.layers.length).join(" + "),
  "editable layers",
);
