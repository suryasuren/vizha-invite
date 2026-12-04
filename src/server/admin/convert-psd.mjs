// Runs in a bounded child process. No database, credentials, network or shell input.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import {
  readPsd,
  getLayerImageData,
  getCompositeImageData,
  initializeCanvas,
} from "ag-psd";
import sharp from "sharp";
import fontMap from "./psd-fonts.json" with { type: "json" };
initializeCanvas(
  () => {
    throw Error("Canvas rendering is disabled in PSD preparation");
  },
  (width, height) => {
    if (width * height > 24000000)
      throw Error("PSD bitmap exceeds the pixel limit");
    return { width, height, data: new Uint8ClampedArray(width * height * 4) };
  },
);
export async function convertPSD(input, directory) {
  const psd = readPsd(input, { useRawData: true, skipThumbnail: true });
  if (psd.bitsPerChannel !== 8 || psd.colorMode !== 3)
    throw Error("Save the PSD in 8-bit RGB colour mode before preparing it.");
  if (
    psd.width < 200 ||
    psd.height < 200 ||
    psd.width > 2400 ||
    psd.height > 3200
  )
    throw Error(
      "Use an invitation canvas between 200 × 200 and 2400 × 3200 pixels.",
    );
  const pages = psd.children?.filter((l) => l.artboard);
  if (pages?.length)
    throw Error(
      "Artboard PSDs need an approved editable export. Use a single-page layered PSD for automatic preparation.",
    );
  const layers = [];
  let pixels = 0;
  function collect(items, opacity = 1) {
    for (const l of items || []) {
      if (l.hidden) continue;
      if (
        l.clipping ||
        l.mask ||
        l.vectorMask ||
        l.adjustment ||
        (l.effects &&
          !l.effects.disabled &&
          Object.keys(l.effects).some(
            (k) => !["disabled", "scale"].includes(k),
          ))
      )
        throw Error(
          "Layer “" +
            l.name +
            "” uses masks, clipping, adjustments or effects. Apply them to artwork layers before preparing.",
        );
      if (l.children) {
        if (!["normal", "pass through", undefined].includes(l.blendMode))
          throw Error("Use normal or pass-through layer groups.");
        collect(l.children, opacity * (l.opacity ?? 1));
        continue;
      }
      const w = (l.right || 0) - (l.left || 0),
        h = (l.bottom || 0) - (l.top || 0);
      if (w <= 0 || h <= 0) continue;
      pixels += w * h;
      if (pixels > 80000000 || w > 9600 || h > 12800 || layers.length >= 150)
        throw Error(
          "This PSD exceeds the automatic preparation layer or pixel limit.",
        );
      layers.push({ source: l, opacity: opacity * (l.opacity ?? 1), w, h });
    }
  }
  collect(psd.children);
  if (!layers.some((l) => l.source.text))
    throw Error(
      "This PSD has no editable text layers. Keep invitation wording as live Photoshop text.",
    );
  const assets = {};
  async function image(data) {
    if (!data || data.data.length !== data.width * data.height * 4)
      throw Error(
        "Missing PSD image pixels. Save with Maximize Compatibility enabled.",
      );
    const bytes = await sharp(
      Buffer.from(data.data.buffer, data.data.byteOffset, data.data.byteLength),
      {
        raw: { width: data.width, height: data.height, channels: 4 },
        limitInputPixels: 24000000,
      },
    )
      .webp({ lossless: true, effort: 2 })
      .toBuffer();
    if (bytes.length > 10 * 1024 * 1024)
      throw Error("An artwork layer exceeds 10 MiB after conversion.");
    const hash = createHash("sha256").update(bytes).digest("hex");
    await writeFile(join(directory, hash + ".webp"), bytes);
    assets[hash] = {
      sha256: hash,
      bytes: bytes.length,
      mimeType: "image/webp",
    };
    return hash;
  }
  const output = [],
    fonts = {};
  for (const [i, item] of layers.entries()) {
    const { source: l, w, h, opacity } = item;
    const base = {
      id: "psd-" + i,
      label: l.name || "Layer",
      x: l.left || 0,
      y: l.top || 0,
      w,
      h,
      opacity,
      blend: (l.blendMode || "normal").replaceAll(" ", "-"),
      hidden: false,
      locked: false,
      rotation: 0,
    };
    if (l.text) {
      const t = l.text,
        style = t.style || {},
        m = t.transform || [1, 0, 0, 1, 0, 0],
        font = fontMap[style.font?.name];
      if (!font)
        throw Error(
          "Font “" +
            (style.font?.name || "unknown") +
            "” is not registered for web editing. Register its licensed web font before publishing.",
        );
      if (
        t.shapeType === "box" ||
        t.styleRuns?.length ||
        Math.abs(m[1]) > 0.0001 ||
        Math.abs(m[2]) > 0.0001 ||
        Math.abs(m[0] - m[3]) > 0.0001 ||
        m[0] <= 0 ||
        t.orientation === "vertical" ||
        (t.warp?.style && t.warp.style !== "none") ||
        (style.horizontalScale !== undefined && style.horizontalScale !== 1) ||
        (style.verticalScale !== undefined && style.verticalScale !== 1) ||
        style.fontCaps ||
        style.fontBaseline ||
        style.baselineShift ||
        style.strokeFlag
      )
        throw Error(
          "Text layer “" +
            l.name +
            "” needs simple horizontal point text with one style for automatic editing.",
        );
      const size = (style.fontSize || 0) * m[3],
        align = t.paragraphStyle?.justification || "left";
      if (
        size < 6 ||
        size > 960 ||
        !["left", "center", "right"].includes(align) ||
        !style.fillColor ||
        !("r" in style.fillColor)
      )
        throw Error(
          "Unsupported text size, alignment or colour in “" + l.name + "”.",
        );
      const baseline = (m[5] - base.y) / size,
        inset =
          m[4] -
          base.x -
          (align === "center" ? w / 2 : align === "right" ? w : 0);
      if (baseline < 0 || baseline > 3 || Math.abs(inset) > 100)
        throw Error("Unsupported text geometry in “" + l.name + "”.");
      fonts[style.font.name] = font;
      output.push({
        ...base,
        type: "text",
        text: t.text.replace(/\r/g, "\n").replace(/\n$/, ""),
        font: font.name,
        size,
        weight: 400,
        italic: !!style.fauxItalic,
        underline: !!style.underline,
        align,
        psdBaseline: baseline,
        psdInset: inset,
        leading: style.autoLeading
          ? 1.2
          : (style.leading || size * 1.2) / (style.fontSize || size),
        tracking: ((style.tracking || 0) * size) / 1000,
        color:
          "#" +
          ["r", "g", "b"]
            .map((k) =>
              Math.round(style.fillColor[k]).toString(16).padStart(2, "0"),
            )
            .join(""),
      });
    } else {
      const hash = await image(getLayerImageData(l));
      output.push({
        ...base,
        type: "image",
        src: hash,
        imageEditing: true,
        imageFit: "fill",
        sourceWidth: w,
        sourceHeight: h,
      });
    }
  }
  const cover = await image(getCompositeImageData(psd));
  const text = output
    .filter((l) => l.type === "text")
    .map((l) => l.text)
    .join(" ");
  const language = /[\u0B80-\u0BFF]/.test(text) ? "ta" : "en";
  return {
    document: {
      version: 1,
      design: 1,
      name: "Invitation",
      language,
      width: psd.width,
      height: psd.height,
      background: "#ffffff",
      layers: output,
      fonts: [],
      pages: [],
      pageId: "page-main",
      pageOrder: 0,
      pageName: "Invitation",
    },
    assets,
    cover,
    fonts: Object.values(fonts),
  };
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  try {
    const directory = process.argv[2];
    const result = await convertPSD(
      await readFile(join(directory, "source.psd")),
      directory,
    );
    await writeFile(join(directory, "result.json"), JSON.stringify(result));
  } catch (error) {
    await writeFile(
      join(process.argv[2], "error.json"),
      JSON.stringify({ message: error.message }),
    );
    process.exitCode = 1;
  }
}
