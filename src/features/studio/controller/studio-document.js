import { responsiveImageAttributes } from "../../../lib/responsive-image.js";
import {
  isImportedTemplate,
  importedDocument,
} from "../../personalization/imported-template.js";
const unsavedDrafts = new Map();

export function clearDraftRecovery() {
  unsavedDrafts.clear();
}

export default function initialize(scope, services) {
  (() => {
    const escapeHTML = (value) =>
      String(value).replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c],
      );
    function template(p, language, text, pageIndex = 0) {
      if (isImportedTemplate(p)) {
        const doc = validate(importedDocument(text, p));
        const page = [doc, ...doc.pages][pageIndex] || doc;
        return markup(page).replace(
          'class="studio-card',
          'class="live-invitation imported-invitation studio-card',
        );
      }
      const type = text.typography;
      const typeStyle = `--name-family:'${type.family}';--support-family:'${type.supporting}';--title-family:'${type.titleFamily}';--name-size:${type.names}cqw;--name-weight:${type.weight};--name-leading:${type.leading};--heading-size:${type.heading}cqw;--body-size:${type.body}cqw;--date-size:${type.date}cqw;--age-size:${type.age}cqw;--wording-gap:${type.gap}cqw;--main-gap:${type.mainGap}cqw`;
      const people = `<div class="invitation-names">${text.people.map((name) => `<span>${escapeHTML(name)}</span>`).join('<span class="invitation-ampersand" aria-hidden="true">&amp;</span>')}</div>`;
      const divider =
        '<span class="invitation-divider" aria-hidden="true">✦</span>';
      const detailIcons = {
        date: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-12 4h2m4 0h2m-8 3h2"/>',
        time: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
        place:
          '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
      };
      const details = `<dl class="invitation-event-details">${["date", "time", "place"].map((key) => `<div><dt><svg viewBox="0 0 24 24" aria-hidden="true">${detailIcons[key]}</svg><span>${escapeHTML(text.detailLabels[key])}</span></dt><dd>${escapeHTML(text[key])}</dd></div>`).join("")}</dl>`;
      const wording = `<div class="invitation-intro"><p class="invitation-kicker">${escapeHTML(text.kicker)}</p><p class="invitation-heading">${escapeHTML(text.heading)}</p></div><div class="invitation-main">${divider}${text.age ? `<span class="invitation-age" aria-hidden="true">${escapeHTML(text.age)}</span>` : ""}${people}${divider}</div>${details}<p class="invitation-closing">${escapeHTML(text.closing)}</p>`;
      return `<div class="live-invitation${text.dark ? " live-invitation-dark" : ""}${text.age ? " birthday-invitation" : ""}" data-design="${p.id}" data-collection="${escapeHTML(p.collection || "")}" data-type-theme="${text.theme}" data-lettering="${type.treatment}" data-details="${type.details}" data-names="${type.arrangement}" lang="${language}" style="--writing-top:${text.top}%;--writing-height:${text.height}%;--writing-left:${text.left}%;--writing-width:${text.width}%;${typeStyle}"><img class="invitation-background" src="${escapeHTML(text.background)}" alt="" width="900" height="1350"><div class="invitation-wording">${wording}</div><span class="invitation-watermark" aria-hidden="true"></span><span class="invitation-signature" lang="en">VIZHA INVITES</span><span class="invitation-art-error" role="status" hidden>Artwork could not load. Your invitation wording is shown below.</span></div>`;
    }
    const key = (id, language) => `vizha-studio-v1:${id}:${language}`;
    const number = (v, fallback, min, max) =>
      Number.isFinite(Number(v))
        ? Math.min(max, Math.max(min, Number(v)))
        : fallback;
    const safeImage = (src) =>
      typeof src === "string" &&
      (/^\/?assets\/[a-zA-Z0-9/_.-]+$/.test(src) ||
        /^https:\/\/[a-z]{20}\.supabase\.co\/storage\/v1\/object\/public\/catalogue-assets-public\/products\/[A-Z0-9-]+\/[a-f0-9]{64}\.webp$/.test(
          src,
        ) ||
        /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(src));
    function validate(raw, depth = 0) {
      if (
        !raw ||
        raw.version !== 1 ||
        !Number.isSafeInteger(Number(raw.design)) ||
        Number(raw.design) <= 0 ||
        !Array.isArray(raw.layers) ||
        raw.layers.length > 150
      )
        return null;
      const doc = {
        version: 1,
        design: Number(raw.design),
        language: ["ta", "te", "kn", "ml", "hi", "en"].includes(raw.language)
          ? raw.language
          : "en",
        width: number(raw.width, 600, 200, 2400),
        height: number(raw.height, 900, 200, 3200),
        dark: !!raw.dark,
        background: /^#[\da-f]{6}$/i.test(raw.background)
          ? raw.background
          : "#fbf5e7",
        layers: [],
      };
      for (const [i, l] of raw.layers.entries()) {
        if (
          !l ||
          !["text", "image"].includes(l.type) ||
          (l.type === "image" && !safeImage(l.src))
        )
          continue;
        doc.layers.push({
          id:
            typeof l.id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(l.id)
              ? l.id
              : `layer-${i}`,
          type: l.type,
          label: String(l.label || "Layer").slice(0, 80),
          text: String(l.text || "").slice(0, 2000),
          src: l.src,
          x: number(l.x, 0, -9600, 9600),
          y: number(l.y, 0, -12800, 12800),
          w: number(l.w, 200, l.type === "image" ? 1 : 10, 9600),
          h: number(l.h, 50, l.type === "image" ? 1 : 10, 12800),
          rotation: number(l.rotation, 0, -360, 360),
          opacity: number(l.opacity, 1, 0, 1),
          hidden: !!l.hidden,
          locked: !!l.locked,
          font: String(l.font || "Manrope")
            .replace(/[^a-zA-Z0-9 ,'-]/g, "")
            .slice(0, 100),
          size: number(l.size, 24, 6, 960),
          psdBaseline: Number.isFinite(l.psdBaseline)
            ? number(l.psdBaseline, 0.8, 0, 3)
            : null,
          psdInset: number(l.psdInset, 0, -100, 100),
          weight: number(l.weight, 400, 100, 900),
          italic: !!l.italic,
          underline: !!l.underline,
          strike: !!l.strike,
          textPath: ["arc", "arc-down", "circle", "wave", "rise"].includes(
            l.textPath,
          )
            ? l.textPath
            : "none",
          curve: number(l.curve, 40, -100, 100),
          textCase: ["none", "lowercase", "uppercase", "capitalize"].includes(
            l.textCase,
          )
            ? l.textCase
            : "none",
          color: /^#[\da-f]{6}$/i.test(l.color) ? l.color : "#781d2a",
          align: ["left", "center", "right", "justify"].includes(l.align)
            ? l.align
            : "center",
          leading: number(l.leading, 1.4, 0.7, 3),
          tracking: number(l.tracking, 0, -40, 120),
          imageEditing: !!l.imageEditing,
          imageFit: ["fill", "cover", "contain"].includes(l.imageFit)
            ? l.imageFit
            : "fill",
          photo: !!l.photo,
          photoFrame: ["original", "rounded", "circle"].includes(l.photoFrame)
            ? l.photoFrame
            : "original",
          photoFit: l.photoFit === "contain" ? "contain" : "cover",
          aspectLocked: !!l.aspectLocked,
          qr:
            l.type === "image" &&
            l.qr &&
            [
              "link",
              "venue",
              "whatsapp",
              "upi",
              "text",
              "phone",
              "email",
              "contact",
              "calendar",
            ].includes(l.qr.kind)
              ? {
                  kind: l.qr.kind,
                  value: String(l.qr.value || "").slice(0, 1000),
                  extra: String(l.qr.extra || "").slice(0, 300),
                  name: String(l.qr.name || "").slice(0, 80),
                  amount: String(l.qr.amount || "").slice(0, 20),
                  body: ["square", "rounded", "dots", "horizontal"].includes(
                    l.qr.body,
                  )
                    ? l.qr.body
                    : "square",
                  frame: ["square", "rounded"].includes(l.qr.frame)
                    ? l.qr.frame
                    : "square",
                  ball: ["square", "rounded"].includes(l.qr.ball)
                    ? l.qr.ball
                    : "square",
                  color: /^#[\da-f]{6}$/i.test(l.qr.color)
                    ? l.qr.color
                    : "#681f35",
                }
              : null,
        });
        const added = doc.layers.at(-1);
        Object.assign(added, {
          sourceKey:
            typeof l.sourceKey === "string" ? l.sourceKey.slice(0, 100) : null,
          originalAsset:
            typeof l.originalAsset === "string"
              ? l.originalAsset.slice(0, 100)
              : null,
          group:
            typeof l.group === "string"
              ? l.group.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80)
              : "",
          positionLocked: !!l.positionLocked,
          flipX: !!l.flipX,
          flipY: !!l.flipY,
          cropX: number(l.cropX, 50, 0, 100),
          cropY: number(l.cropY, 50, 0, 100),
          cropZoom: number(l.cropZoom, 1, 1, 5),
          brightness: number(l.brightness, 100, 0, 200),
          contrast: number(l.contrast, 100, 0, 200),
          saturation: number(l.saturation, 100, 0, 200),
          warmth: number(l.warmth, 0, 0, 100),
          hue: number(l.hue, 0, -180, 180),
          sourceWidth: number(l.sourceWidth, 0, 0, 20000),
          sourceHeight: number(l.sourceHeight, 0, 0, 20000),
          originalSrc: safeImage(l.originalSrc) ? l.originalSrc : null,
          padding: number(l.padding, 0, 0, 100),
          vertical: ["top", "center", "bottom"].includes(l.vertical)
            ? l.vertical
            : "top",
          shadow: !!l.shadow,
          outline: number(l.outline, 0, 0, 5),
          outlineColor: /^#[\da-f]{6}$/i.test(l.outlineColor)
            ? l.outlineColor
            : "#ffffff",
          blend: [
            "normal",
            "multiply",
            "screen",
            "overlay",
            "darken",
            "lighten",
            "color-burn",
            "color-dodge",
            "soft-light",
            "hard-light",
            "difference",
            "exclusion",
            "hue",
            "saturation",
            "color",
            "luminosity",
          ].includes(l.blend)
            ? l.blend
            : "normal",
          runs: Array.isArray(l.runs)
            ? l.runs
                .slice(0, 300)
                .filter((r) => r && typeof r === "object")
                .map((r) => ({
                  text: String(r.text || "").slice(0, 2000),
                  bold: !!r.bold,
                  italic: !!r.italic,
                  underline: !!r.underline,
                  color: /^#[\da-f]{6}$/i.test(r.color) ? r.color : null,
                }))
            : null,
        });
        if (added.runs?.map((r) => r.text).join("") !== added.text)
          added.runs = null;
        if (added.qr) {
          added.opacity = 1;
          added.w = Math.max(160, added.w);
          added.h = added.w;
          added.aspectLocked = true;
        }
      }
      doc.fonts = Array.isArray(raw.fonts)
        ? raw.fonts
            .filter(
              (f) =>
                f &&
                /^[a-zA-Z0-9 -]{1,60}$/.test(f.name) &&
                /^data:(font\/(woff2?|ttf)|application\/(font-woff|octet-stream|x-font-ttf));base64,[A-Za-z0-9+/=]+$/.test(
                  f.src,
                ) &&
                f.src.length < 2800000,
            )
            .slice(0, 4)
        : [];
      doc.name = String(raw.name || "Invitation").slice(0, 100);
      doc.pageId =
        typeof raw.pageId === "string" ? raw.pageId.slice(0, 100) : "page-main";
      doc.pageOrder = number(raw.pageOrder, 0, 0, 100);
      doc.pageName = String(raw.pageName || "Invitation").slice(0, 60);
      doc.gradient =
        raw.gradient && ["linear", "radial"].includes(raw.gradient.type)
          ? {
              type: raw.gradient.type,
              angle: number(raw.gradient.angle, 135, 0, 360),
              colors: (Array.isArray(raw.gradient.colors)
                ? raw.gradient.colors
                : []
              )
                .filter((c) => /^#[\da-f]{6}$/i.test(c))
                .slice(0, 5),
            }
          : null;
      if (doc.gradient?.colors.length < 2) doc.gradient = null;
      doc.pages =
        depth === 0 && Array.isArray(raw.pages)
          ? raw.pages
              .slice(0, 11)
              .map((p) =>
                validate(
                  {
                    ...p,
                    version: 1,
                    design: doc.design,
                    language: doc.language,
                  },
                  1,
                ),
              )
              .filter(Boolean)
          : [];
      const pageIds = new Set([doc.pageId]);
      for (const [i, p] of doc.pages.entries()) {
        if (pageIds.has(p.pageId)) {
          let suffix = i + 1;
          do {
            p.pageId = "page-" + suffix++;
          } while (pageIds.has(p.pageId));
          p.pageOrder = i + 1;
        }
        pageIds.add(p.pageId);
      }
      const seen = new Set();
      for (const l of doc.layers) {
        if (seen.has(l.id)) {
          let suffix = seen.size;
          do {
            l.id = "layer-" + suffix++ + "-copy";
          } while (seen.has(l.id));
        }
        seen.add(l.id);
      }
      return doc;
    }
    function read(id, language) {
      try {
        const doc = validate(
          JSON.parse(
            unsavedDrafts.get(key(id, language)) ??
              localStorage.getItem(key(id, language)),
          ),
        );
        return doc?.design === Number(id) && doc.language === language
          ? doc
          : null;
      } catch {
        return null;
      }
    }
    function save(doc) {
      let serialized;
      let storageKey;
      try {
        storageKey = key(doc.design, doc.language);
        serialized = JSON.stringify(doc);
        localStorage.setItem(storageKey, serialized);
        unsavedDrafts.delete(storageKey);
        return true;
      } catch {
        if (serialized && storageKey) unsavedDrafts.set(storageKey, serialized);
        return false;
      }
    }
    function background(doc) {
      return doc.gradient
        ? `${doc.gradient.type}-gradient(${doc.gradient.type === "linear" ? doc.gradient.angle + "deg" : "circle"},${doc.gradient.colors.join(",")})`
        : doc.background;
    }
    function textStyle(l, doc) {
      return `font-family:${escapeHTML(l.font)},'Noto Sans Tamil','Noto Sans Telugu','Noto Sans Kannada','Noto Sans Malayalam','Noto Sans Devanagari',sans-serif;font-size:${(l.size / doc.width) * 100}cqw;font-weight:${l.weight};font-style:${l.italic ? "italic" : "normal"};text-transform:${l.textCase || "none"};text-decoration:${[l.underline ? "underline" : "", l.strike ? "line-through" : ""].filter(Boolean).join(" ") || "none"};color:${l.color};text-align:${l.align};line-height:${l.leading};letter-spacing:${(l.tracking / doc.width) * 100}cqw;${l.shadow ? "text-shadow:0 2px 3px #00000040;" : ""}${l.outline ? "-webkit-text-stroke:" + l.outline + "px " + l.outlineColor + ";paint-order:stroke fill;" : ""}`;
    }
    let textPathSequence = 0;
    function layerMarkup(l, doc, editable = false, options = {}) {
      const style = `left:${(l.x / doc.width) * 100}%;top:${(l.y / doc.height) * 100}%;width:${(l.w / doc.width) * 100}%;height:${(l.h / doc.height) * 100}%;transform:rotate(${l.rotation}deg) scale(${l.flipX ? -1 : 1},${l.flipY ? -1 : 1});opacity:${l.opacity};mix-blend-mode:${l.blend || "normal"};${l.hidden ? "display:none;" : ""}`;
      let content;
      if (l.type === "image") {
        const photoStyle =
          !l.qr && (l.photo || l.imageEditing)
            ? `object-fit:${l.photo ? (l.photoFit === "contain" ? "contain" : "cover") : l.imageFit || "fill"};object-position:${l.cropX ?? 50}% ${l.cropY ?? 50}%;transform:scale(${l.cropZoom || 1});transform-origin:${l.cropX ?? 50}% ${l.cropY ?? 50}%;filter:brightness(${l.brightness ?? 100}%) contrast(${l.contrast ?? 100}%) saturate(${l.saturation ?? 100}%) sepia(${l.warmth || 0}%) hue-rotate(${l.hue || 0}deg);`
            : "";
        content = `<div class="studio-image-frame" style="width:100%;height:100%;overflow:hidden;border-radius:${l.photoFrame === "circle" ? "50%" : l.photoFrame === "rounded" ? "12%" : "0"}"><img ${options.thumbnail || options.displayScale ? responsiveImageAttributes(l.src, l.w, l.h, options.thumbnail ? "22px" : `${Math.ceil(l.w * options.displayScale * (l.cropZoom || 1))}px`) : `src="${escapeHTML(l.src)}"`} ${options.thumbnail ? 'loading="lazy" fetchpriority="low"' : 'decoding="async"'} alt="${l.qr ? escapeHTML(l.label) : ""}" draggable="false" style="display:block;width:100%;height:100%;max-height:none;pointer-events:none;${photoStyle}"></div>`;
      } else {
        const visibleText = (text) =>
          l.textCase === "capitalize" ? text.toLocaleLowerCase("en") : text;
        const wording =
          l.runs
            ?.map(
              (r) =>
                `<span style="${r.bold ? "font-weight:700;" : ""}${r.italic ? "font-style:italic;" : ""}${r.underline ? "text-decoration:underline;" : ""}${r.color ? "color:" + r.color + ";" : ""}">${escapeHTML(visibleText(r.text))}</span>`,
            )
            .join("") || escapeHTML(visibleText(l.text));
        content = `<span class="studio-text-frame" style="display:flex;flex-direction:column;justify-content:${l.vertical === "center" ? "center" : l.vertical === "bottom" ? "flex-end" : "flex-start"};padding:${((l.padding || 0) / doc.width) * 100}cqw;${textStyle(l, doc)}"><span class="studio-text-content">${wording}</span></span>`;
        if (
          l.psdBaseline !== null &&
          Number.isFinite(l.psdBaseline) &&
          !l.runs
        ) {
          const x =
            (l.align === "center" ? l.w / 2 : l.align === "right" ? l.w : 0) +
            l.psdInset +
            (l.align === "left"
              ? l.padding
              : l.align === "right"
                ? -l.padding
                : 0);
          const lines = visibleText(l.text).split(/\r?\n/);
          const remaining = Math.max(
            0,
            l.h - 2 * l.padding - l.size * l.leading * lines.length,
          );
          const y =
            l.padding +
            (l.vertical === "center"
              ? remaining / 2
              : l.vertical === "bottom"
                ? remaining
                : 0);
          content = `<svg class="studio-text-frame" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l.w} ${l.h}" style="display:block;width:100%;height:100%;overflow:visible;pointer-events:none" aria-label="${escapeHTML(l.text)}"><text class="studio-text-content" text-anchor="${l.align === "center" ? "middle" : l.align === "right" ? "end" : "start"}" style="${textStyle(l, doc)}font-size:${l.size}px;letter-spacing:${l.tracking}px;fill:${l.color};-webkit-text-stroke:0;stroke:${l.outline ? l.outlineColor : "none"};stroke-width:${l.outline || 0};paint-order:stroke fill">${lines.map((line, index) => `<tspan x="${x}" y="${y + l.size * (l.psdBaseline + index * l.leading)}">${escapeHTML(line)}</tspan>`).join("")}</text></svg>`;
        }
        if (
          ["arc", "arc-down", "circle", "wave", "rise"].includes(l.textPath)
        ) {
          const id =
              "text-arc-" +
              (editable ? "editor" : ++textPathSequence) +
              "-" +
              escapeHTML(l.id),
            pad = Math.min(l.w * 0.1, l.size),
            mid = l.h / 2,
            bend = ((l.curve ?? 40) / 100) * Math.max(0, l.h - l.size * 2);
          let path = `M ${pad} ${mid + bend / 2} Q ${l.w / 2} ${mid - bend / 2} ${l.w - pad} ${mid + bend / 2}`;
          if (l.textPath === "arc-down") {
            const b = Math.abs(bend);
            path = `M ${pad} ${mid - b / 2} Q ${l.w / 2} ${mid + b / 2} ${l.w - pad} ${mid - b / 2}`;
          }
          if (l.textPath === "circle") {
            const r = Math.max(1, Math.min(l.w, l.h) / 2 - l.size),
              cx = l.w / 2,
              cy = l.h / 2;
            path = `M ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r}`;
          }
          if (l.textPath === "wave")
            path = `M ${pad} ${mid} C ${l.w * 0.25} ${mid - bend} ${l.w * 0.25} ${mid - bend} ${l.w / 2} ${mid} S ${l.w * 0.75} ${mid + bend} ${l.w - pad} ${mid}`;
          if (l.textPath === "rise")
            path = `M ${pad} ${mid + bend / 2} L ${l.w - pad} ${mid - bend / 2}`;
          content = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l.w} ${l.h}" width="100%" height="100%" overflow="visible" style="display:block;width:100%;height:100%;fill:none;stroke:none"><defs><path id="${id}" d="${path}"/></defs><text fill="${l.color}" style="${textStyle(l, doc)}font-size:${l.size}px;letter-spacing:${l.tracking}px;fill:${l.color};stroke:none"><textPath href="#${id}" startOffset="${l.align === "left" ? "0%" : l.align === "right" ? "100%" : "50%"}" text-anchor="${l.align === "left" ? "start" : l.align === "right" ? "end" : "middle"}">${escapeHTML(visibleText(l.text.replace(/\n/g, " ")))}</textPath></text></svg>`;
        }
      }
      const accessibleLabel =
        l.type === "text" && l.text.trim()
          ? `${l.text.replace(/\s+/g, " ").trim()} — ${l.label}`
          : l.label;
      return `<div class="studio-object${l.locked ? " is-locked" : ""}" data-layer="${escapeHTML(l.id)}" style="${style}"${editable ? ` tabindex="0" role="button" aria-label="${escapeHTML(accessibleLabel)}${l.locked ? ", locked" : ""}"` : ""}>${content}</div>`;
    }
    function customFonts(doc) {
      return (doc.fonts || [])
        .map(
          (f) =>
            `@font-face{font-family:'${f.name}';src:url('${f.src}');font-display:block;}`,
        )
        .join("");
    }
    function markup(doc, editable = false, options = {}) {
      return `<div class="studio-card${doc.dark ? " live-invitation-dark" : ""}" lang="${doc.language}" style="aspect-ratio:${doc.width}/${doc.height};background:${background(doc)}">${doc.fonts?.length ? `<style>${customFonts(doc)}</style>` : ""}${doc.layers.map((l) => layerMarkup(l, doc, editable, options)).join("")}<span class="invitation-watermark" aria-hidden="true"></span></div>`;
    }
    services.VizhaStudio = {
      template,
      key,
      read,
      save,
      validate,
      markup,
      layerMarkup,
      safeImage,
      background,
      customFonts,
    };
  })();
}
