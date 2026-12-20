import { compactStudio, fitStudioPage } from "../studio-viewport.js";
import { responsiveImageAttributes } from "../../../lib/responsive-image.js";
import { notify } from "@/lib/notifications";
import {
  isImportedTemplate,
  importedDocument,
} from "../../personalization/imported-template.js";
import { fitInvitationWording } from "../../personalization/fit-wording";
import {
  createInvitation,
  textSnapshot,
  wording,
} from "../../personalization/storage";

export default function initialize(scope, services) {
  return (async () => {
    "use strict";

    const $ = (s) => scope.querySelector(s),
      $$ = (s) => [...scope.querySelectorAll(s)],
      core = services.VizhaStudio;
    const cartStore = services.cart;
    let invitation = null;
    const sessionLanguages = new Map();
    const esc = (s) =>
      String(s).replace(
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
    const clone = (x) => JSON.parse(JSON.stringify(x));
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const icons = {
      text: '<path d="M4 5h16M12 5v15M8 20h8"/>',
      layers: '<path d="m12 3 10 5-10 5L2 8Zm-9 10 9 5 9-5m-18 5 9 5 9-5"/>',
      image:
        '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',
      eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
      hidden:
        '<path d="m3 3 18 18M9 5a12 12 0 0 1 13 7s-2 4-6 6M6 6c-3 2-4 6-4 6s4 7 10 7l3-1"/>',
      lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
      undo: '<path d="M4 5v6h6m-6 0a8 8 0 1 1 2 8"/>',
      redo: '<path d="M20 5v6h-6m6 0a8 8 0 1 0-2 8"/>',
      move: '<path d="M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4"/>',
    };
    const icon = (n) =>
      `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[n] || icons.image}</svg>`;
    $("#undo").innerHTML = icon("undo");
    $("#redo").innerHTML = icon("redo");
    $(".watermark-note").innerHTML =
      `${icon("lock")}<div><strong>Vizha watermark</strong><small>Fixed on every preview</small></div>`;
    const languages = {
      ta: "Tamil",
      te: "Telugu",
      kn: "Kannada",
      ml: "Malayalam",
      hi: "Hindi",
      en: "English",
    };
    const params = new URLSearchParams(location.search);
    let language = languages[params.get("language")]
        ? params.get("language")
        : "ta",
      product,
      doc,
      selected = null,
      zoom = 1,
      fitted = true,
      undo = [],
      redo = [],
      pending = false,
      saveTimer,
      drag = null,
      loadingLanguage = false;
    let studioTools, enhanced, inspector;
    let selectedIds = new Set();
    const selectedLayers = () =>
      doc?.layers.filter((l) => selectedIds.has(l.id)) || [];
    const historyAssets = new Map(),
      assetKeys = new Map();
    let assetSequence = 0;
    const state = () =>
      JSON.stringify(doc, (key, value) => {
        if (
          ["src", "originalSrc"].includes(key) &&
          typeof value === "string" &&
          value.length > 500
        ) {
          if (!assetKeys.has(value)) {
            const id = "asset-" + ++assetSequence;
            assetKeys.set(value, id);
            historyAssets.set(id, value);
          }
          return {
            historyAsset: assetKeys.get(value),
          };
        }
        return value;
      });
    const restoreState = (value) =>
      JSON.parse(value, (key, v) =>
        v && typeof v === "object" && v.historyAsset
          ? historyAssets.get(v.historyAsset)
          : v,
      );
    const current = () => doc?.layers.find((l) => l.id === selected);
    const uid = () =>
      `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const message = (text, tone = "info") => notify(text, tone, "studio");
    function record() {
      undo.push(state());
      if (undo.length > 60) undo.shift();
      redo = [];
      historyButtons();
    }
    function historyButtons() {
      $("#undo").disabled = !undo.length;
      $("#redo").disabled = !redo.length;
    }
    function persist() {
      scope.clearTimeout(saveTimer);
      if (!doc) return true;
      if (enhanced?.conflicted()) {
        pending = true;
        return false;
      }
      let ok = true;
      try {
        if (!params.has("edit")) ok = core.save(doc);
        if (invitation) {
          if (invitation.document && invitation.language !== doc.language) {
            invitation.languageDrafts ||= {};
            invitation.languageDrafts[invitation.language] = clone(
              invitation.document,
            );
          }
          invitation.document = clone(doc);
          invitation.design = doc.design;
          invitation.language = doc.language;
          invitation.origin = "studio";
          cartStore.saveWorking(invitation);
        }
      } catch {
        ok = false;
      }
      pending = !ok;
      $("#save-status").textContent = params.has("edit")
        ? ok
          ? "Working changes · Update cart to save"
          : "Changes could not be prepared"
        : ok
          ? "Saved in this browser"
          : "Not saved · browser storage is full or unavailable";
      if (ok) enhanced?.saved();
      else
        notify(
          params.has("edit")
            ? "Your changes could not be prepared. Keep this editor open and try again."
            : "Your changes couldn’t be saved. Browser storage is full or unavailable.",
          "error",
          "studio",
        );
      return ok;
    }
    function changed() {
      enhanced?.changing();
      pending = true;
      if ($("#save-status").textContent !== "Saving…")
        $("#save-status").textContent = "Saving…";
      scope.clearTimeout(saveTimer);
      saveTimer = scope.setTimeout(persist, 300);
    }
    function renderCanvas() {
      const tree = document.createElement("template");
      tree.innerHTML = core.markup(doc, true, { displayScale: zoom });
      const card = tree.content.firstElementChild;
      card.style.width = `${doc.width}px`;
      card.style.transform = `scale(${zoom})`;
      card.style.setProperty("--studio-scale", String(zoom));
      $("#canvas-wrap").style.width = `${doc.width * zoom}px`;
      $("#canvas-wrap").style.height = `${doc.height * zoom}px`;
      const byId = new Map(doc.layers.map((l) => [l.id, l]));
      for (const el of card.querySelectorAll("[data-layer]")) {
        const l = byId.get(el.dataset.layer);
        el.setAttribute("aria-pressed", String(selectedIds.has(l.id)));
        if (selectedIds.has(l.id)) {
          el.classList.add("is-selected");
          if (!l.locked && !l.positionLocked && selectedIds.size === 1)
            el.insertAdjacentHTML(
              "beforeend",
              '<span class="resize-handle" aria-hidden="true"></span>',
            );
        }
      }
      services.VizhaStudioDOM.patch($("#canvas-wrap"), tree.content);
      $("#canvas-wrap").firstElementChild.style.transform = `scale(${zoom})`;
      $("#canvas-wrap").firstElementChild.style.setProperty(
        "--studio-scale",
        String(zoom),
      );
      inspector?.positionToolbar();
    }
    function renderLayers() {
      const active = document.activeElement,
        focusKey = active?.dataset.select
          ? '[data-select="' + active.dataset.select + '"]'
          : active?.dataset.visibility
            ? '[data-visibility="' + active.dataset.visibility + '"]'
            : null;
      services.VizhaStudioDOM.html(
        $("#layer-list"),
        [...doc.layers]
          .reverse()
          .map(
            (l) =>
              `<div draggable="true" data-row="${l.id}" class="layer-row${selectedIds.has(l.id) ? " is-selected" : ""}"><button type="button" data-select="${l.id}" aria-pressed="${selectedIds.has(l.id)}">${l.type === "text" ? icon("text") : `<img ${responsiveImageAttributes(l.src, l.w, l.h, "22px")} alt="" loading="lazy" decoding="async">`}<span>${esc(l.label)}</span>${l.locked ? icon("lock") : ""}</button><button type="button" data-visibility="${l.id}" aria-label="${l.hidden ? "Show" : "Hide"} ${esc(l.label)}">${icon(l.hidden ? "hidden" : "eye")}</button></div>`,
          )
          .join(""),
      );
      $("#paper-colour").value = doc.background;
      if (focusKey)
        $("#layer-list").querySelector(focusKey)?.focus({
          preventScroll: true,
        });
    }
    function field(prop, label, value, type = "number", extra = "") {
      return `<label><span>${label}</span><input data-prop="${prop}" type="${type}" value="${esc(value)}" ${extra}></label>`;
    }
    function renderBaseProperties(panel) {
      const l = current();
      $("#selection-kind").textContent = l
        ? l.qr
          ? "QR code"
          : l.photo
            ? "Photo"
            : l.type === "text"
              ? "Text"
              : "Artwork"
        : "Canvas";
      if (!l) {
        panel.innerHTML = `<div class="empty-selection">${icon("move")}<h2>Your design, your way</h2><p>Select a name, a line of text or an artwork layer. Its editing tools will appear here.</p></div><div class="keyboard-note"><strong>A few helpful shortcuts</strong><br>Arrow keys · Move a selected layer<br>Shift + arrow · Move a little further<br>⌘ / Ctrl Z · Undo your last change<br>Delete · Remove selected layer</div>`;
        return;
      }
      if (l.locked) {
        panel.innerHTML = `<div class="selection-title">${esc(l.label)}</div><p class="muted">This layer is locked to avoid accidental changes.</p><button type="button" data-action="lock">Unlock layer</button>`;
        return;
      }
      const regional = {
        ta: ["Noto Serif Tamil", "Arima", "Catamaran", "Noto Sans Tamil"],
        te: ["Noto Serif Telugu", "Noto Sans Telugu"],
        kn: ["Noto Serif Kannada", "Noto Sans Kannada"],
        ml: ["Noto Serif Malayalam", "Noto Sans Malayalam"],
        hi: ["Noto Serif Devanagari", "Noto Sans Devanagari"],
        en: [],
      };
      const fonts = [
        ...new Set([
          l.font,
          ...regional[language],
          "Playfair Display",
          "Cormorant Garamond",
          "Allura",
          "Manrope",
          "Bricolage Grotesque",
          "Capriola",
        ]),
      ];
      panel.innerHTML = `<div class="selection-title">${esc(l.label)}</div>${l.type === "text" ? `<div class="property-group"><label><span>Wording</span><textarea data-prop="text" maxlength="2000" lang="${language}">${esc(l.text)}</textarea></label><label><span>Font family</span><select data-prop="font">${fonts.map((f) => `<option${f === l.font ? " selected" : ""}>${esc(f)}</option>`).join("")}</select></label><div class="property-row">${field("size", "Font size", l.size, "number", 'min="6" max="960" step="1"')}${field("color", "Text colour", l.color, "color")}</div><div class="format-buttons" aria-label="Text style"><button data-action="bold" aria-label="Bold" aria-pressed="${l.weight >= 700}"><b>B</b></button><button data-action="italic" aria-label="Italic" aria-pressed="${l.italic}"><i>I</i></button><button data-action="underline" aria-label="Underline" aria-pressed="${l.underline}"><u>U</u></button></div><label><span>Alignment</span><select data-prop="align">${["left", "center", "right"].map((a) => `<option value="${a}"${a === l.align ? " selected" : ""}>${a[0].toUpperCase() + a.slice(1)}</option>`).join("")}</select></label><div class="property-row">${field("leading", "Line spacing", l.leading, "number", 'min="0.7" max="3" step="0.1"')}${field("tracking", "Letter spacing", l.tracking, "number", 'min="-40" max="120" step="0.5"')}</div></div>` : `<div class="property-group">${l.qr ? '<p class="muted">Edit the destination, pattern and corner styles. The white border and square proportions help it scan.</p><button type="button" data-action="edit-qr">Edit QR code</button>' : l.photo ? `<label><span>Photo frame</span><select data-prop="photoFrame">${["original", "rounded", "circle"].map((v) => `<option value="${v}"${(l.photoFrame || "original") === v ? " selected" : ""}>${v === "original" ? "Rectangle" : v === "rounded" ? "Rounded corners" : "Circle"}</option>`).join("")}</select></label><label><span>Photo fit</span><select data-prop="photoFit"><option value="cover"${l.photoFit !== "contain" ? " selected" : ""}>Fill frame</option><option value="contain"${l.photoFit === "contain" ? " selected" : ""}>Show whole photo</option></select></label><button type="button" data-action="replace-photo">Replace photo</button>` : `<p class="muted">Move, resize or rotate this artwork.</p>${l.label === "Original artwork" ? '<p class="muted">This illustration is one image. Details inside it are not separate layers.</p>' : ""}`}</div>`}
 <div class="property-group"><h3>Position &amp; size</h3><div class="property-row">${field("x", "X position", Math.round(l.x))}${field("y", "Y position", Math.round(l.y))}</div><div class="property-row">${field("w", "Width", Math.round(l.w), "number", 'min="10" max="9600"')}${field("h", "Height", Math.round(l.h), "number", 'min="10" max="9600"')}</div><div class="property-row">${field("rotation", "Rotation °", Math.round(l.rotation), "number", 'min="-360" max="360"')}${l.qr ? "" : field("opacity", "Opacity %", Math.round(l.opacity * 100), "number", 'min="0" max="100"')}</div>${l.photo ? (l.photoFrame === "circle" ? '<p class="muted">Circle frames keep equal width and height.</p>' : `<label class="ratio-control"><input type="checkbox" data-prop="aspectLocked"${l.aspectLocked ? " checked" : ""}> Keep proportions</label>`) : ""}<button type="button" data-action="center">Centre horizontally</button></div>
 <div class="property-group"><h3>Arrange layer</h3><div class="property-actions"><button type="button" data-action="back">Send backward</button><button type="button" data-action="front">Bring forward</button></div><div class="property-actions" style="margin-top:8px"><button type="button" data-action="duplicate">Duplicate</button><button type="button" data-action="lock">Lock</button><button type="button" class="danger" data-action="delete">Delete</button></div></div>`;
    }
    function renderProperties() {
      const panel = $("#properties"),
        next = document.createElement("div");
      inspector?.remember(panel, current(), selectedLayers());
      renderBaseProperties(next);
      enhanced?.properties(next);
      inspector?.decorate(next, current(), selectedLayers(), doc);
      services.VizhaStudioDOM.patch(panel, next);
      inspector?.mounted(panel, current(), selectedLayers());
    }
    function select(
      id,
      { focus = false, add = false, individual = false } = {},
    ) {
      const l = doc.layers.find((x) => x.id === id);
      const ids =
        l?.group && !individual
          ? doc.layers.filter((x) => x.group === l.group).map((x) => x.id)
          : id
            ? [id]
            : [];
      if (add) {
        for (const v of ids) {
          if (selectedIds.has(v)) selectedIds.delete(v);
          else selectedIds.add(v);
        }
      } else selectedIds = new Set(ids);
      selected = selectedIds.has(id) ? id : [...selectedIds].at(-1) || null;
      renderCanvas();
      renderLayers();
      renderProperties();
      enhanced?.render();
      if (focus)
        $(`#canvas-wrap [data-layer="${id}"]`)?.focus({
          preventScroll: true,
        });
    }
    function refresh({ canvas = true } = {}) {
      selectedIds = new Set(
        [...selectedIds].filter((id) => doc.layers.some((l) => l.id === id)),
      );
      if (selected && !selectedIds.size) selectedIds.add(selected);
      if (canvas) renderCanvas();
      renderLayers();
      renderProperties();
      historyButtons();
      enhanced?.render();
    }
    function fittedZoom() {
      return fitStudioPage($("#stage"), doc);
    }
    function fit() {
      if (!doc) return;
      zoom = fittedZoom();
      fitted = true;
      applyZoom();
    }
    function applyZoom() {
      if (!doc) return;
      $("#zoom-value").textContent = `${Math.round(zoom * 100)}%`;
      renderCanvas();
    }
    const svgData = (body) =>
      "data:image/svg+xml;charset=utf-8," + encodeURIComponent(body);
    const decorationDefs = [
      [
        "Blessing divider",
        '<path d="M8 30h67m50 0h67"/><path d="m100 20 5 10-5 10-5-10Z" fill="#a47c35"/>',
        200,
        60,
      ],
      [
        "Lotus",
        '<path d="M60 61C31 48 38 21 60 7c22 14 29 41 0 54Zm0 0C26 64 8 46 10 24c27 2 43 13 50 37Zm0 0c34 3 52-15 50-37-27 2-43 13-50 37ZM60 62C32 79 10 66 3 48m57 14c28 17 50 4 57-14"/>',
        120,
        85,
      ],
      [
        "Botanical sprig",
        '<path d="M24 115C68 79 73 52 76 8M55 77C25 79 20 62 22 48c19 2 31 14 33 29ZM66 55c26 0 33-18 30-29-19 0-29 13-30 29ZM40 96C15 99 5 86 6 76c19-2 30 5 34 20ZM73 30C54 26 52 13 57 3c15 6 20 14 16 27Z"/>',
        110,
        125,
      ],
      [
        "Arch frame",
        '<path d="M10 265V100a90 90 0 0 1 180 0v165Z"/>',
        200,
        280,
      ],
    ];
    const decorations = decorationDefs.map(([label, body, w, h]) => ({
      label,
      w,
      h,
      src: svgData(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none" stroke="#a47c35" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
      ),
    }));
    $("#decoration-list").innerHTML = decorations
      .map(
        (d, i) =>
          `<button type="button" data-decoration="${i}"><img src="${d.src}" alt=""><span>${d.label}</span></button>`,
      )
      .join("");
    function layerDefaults() {
      return {
        id: uid(),
        type: "text",
        label: "Your text",
        text: "Your words here",
        x: 150,
        y: 300,
        w: 300,
        h: 80,
        rotation: 0,
        opacity: 1,
        hidden: false,
        locked: false,
        font:
          doc?.language === "en"
            ? "Playfair Display"
            : services.InvitationTypography.forDesign(product.id, language)
                .family,
        size: 30,
        weight: 400,
        color: doc?.dark ? "#f8eac9" : "#781d2a",
        align: "center",
        leading: 1.5,
        tracking: 0,
        italic: false,
        underline: false,
      };
    }
    function addLayer(l) {
      if (doc.layers.length >= 150) {
        message(
          "This invitation already has 150 layers. Remove a layer before adding more.",
        );
        return null;
      }
      record();
      doc.layers.push({
        ...layerDefaults(),
        ...l,
      });
      select(doc.layers.at(-1).id);
      changed();
      if (compactStudio()) enhanced?.mobile("properties");
      return doc.layers.at(-1);
    }
    function rgbHex(rgb) {
      const v = rgb.match(/[\d.]+/g);
      return v
        ? "#" +
            v
              .slice(0, 3)
              .map((x) => Math.round(Number(x)).toString(16).padStart(2, "0"))
              .join("")
        : "#781d2a";
    }
    async function splitVector(url, width, height) {
      const raw = await services.VizhaNetwork.text(url);
      const xml = new DOMParser().parseFromString(raw, "image/svg+xml");
      const svg = xml.documentElement;
      if (svg.localName !== "svg") throw Error("Invalid artwork");
      const host = document.createElement("div");
      host.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${height}px`;
      host.append(document.importNode(svg, true));
      scope.appendBody(host);
      const mounted = host.firstElementChild;
      mounted.style.width = `${width}px`;
      mounted.style.height = `${height}px`;
      const rootBox = mounted.getBoundingClientRect();
      const vb = mounted.viewBox.baseVal;
      const sx = width / vb.width,
        sy = height / vb.height;
      const pieces = [];
      let n = 0;
      for (const child of mounted.children) {
        if (["title", "desc", "defs", "metadata"].includes(child.localName))
          continue;
        const r = child.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const x = (r.left - rootBox.left) / sx + vb.x,
          y = (r.top - rootBox.top) / sy + vb.y,
          w = r.width / sx,
          h = r.height / sy,
          pad = 2;
        const defs = mounted.querySelector("defs")?.outerHTML || "";
        const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}" fill="${mounted.getAttribute("fill") || "black"}">${defs}${new XMLSerializer().serializeToString(child)}</svg>`;
        pieces.push({
          ...layerDefaults(),
          id: uid(),
          type: "image",
          label:
            child.localName === "rect" && n === 0
              ? "Paper artwork"
              : `Artwork ${++n}`,
          src: svgData(markup),
          x: (x - vb.x - pad) * sx,
          y: (y - vb.y - pad) * sy,
          w: (w + pad * 2) * sx,
          h: (h + pad * 2) * sy,
        });
      }
      host.remove();
      return pieces;
    }
    async function seed() {
      const sample = services.InvitationPreview.content(product, language);
      if (!sample)
        throw Error("This design is not available in the studio yet.");
      let old = {};
      try {
        old =
          JSON.parse(
            localStorage.getItem(
              `vizha-invitation-draft-v1:${product.id}:${language}`,
            ),
          ) || {};
      } catch {}
      const content = wording(
        sample,
        (invitation?.basicLanguage || invitation?.language) === language
          ? invitation.basic
          : params.has("edit")
            ? {}
            : old,
      );
      if (isImportedTemplate(product)) {
        // Built first so the fonts of the chosen language are the ones loaded.
        const template = core.validate(importedDocument(content, product));
        if (!template) throw Error("This invitation template is unavailable.");
        const custom = document.createElement("style");
        custom.textContent = core.customFonts(template);
        scope.appendBody(custom);
        const faces = new Map(
          template.layers
            .filter((l) => l.type === "text")
            .map((l) => [l.font, l]),
        );
        await Promise.all(
          [...faces.values()].map((l) =>
            document.fonts.load(
              `${l.italic ? "italic" : "normal"} ${l.weight} 40px "${l.font}"`,
              l.text || "A",
            ),
          ),
        );
        return template;
      }
      $("#seed-container").innerHTML = core.template(product, language, {
        ...content,
        background: new URL(content.background, location.origin + "/").href,
      });
      $("#seed-container").getBoundingClientRect();
      await Promise.all(
        [...$("#seed-container").querySelectorAll("p,span,dd,dt")].map((el) => {
          const cs = getComputedStyle(el);
          return document.fonts.load(
            `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
            el.textContent || "A",
          );
        }),
      );
      await document.fonts.ready;
      await new Promise((resolve) =>
        scope.requestAnimationFrame(() => scope.requestAnimationFrame(resolve)),
      );
      const card = $("#seed-container .live-invitation");
      fitInvitationWording(card);
      const bounds = card.getBoundingClientRect();
      const initial = {
        version: 1,
        design: product.id,
        language,
        width: 600,
        height: Math.round(bounds.height),
        background: rgbHex(getComputedStyle(card).backgroundColor),
        dark: !!content.dark,
        layers: [],
      };
      if (content.background.endsWith(".svg"))
        initial.layers = await splitVector(
          "/" + content.background.replace(/^\//, ""),
          600,
          initial.height,
        );
      else
        initial.layers.push({
          ...layerDefaults(),
          type: "image",
          label: "Original artwork",
          src: "/" + content.background.replace(/^\//, ""),
          x: 0,
          y: 0,
          w: 600,
          h: initial.height,
        });
      const nodes = card.querySelectorAll(
        ".invitation-kicker,.invitation-heading,.invitation-names>span,.invitation-age,.invitation-divider,.invitation-event-details dt>span,.invitation-event-details dd,.invitation-closing",
      );
      const labels = {
        "invitation-kicker": "Opening line",
        "invitation-heading": "Invitation heading",
        "invitation-ampersand": "Ampersand",
        "invitation-age": "Age",
        "invitation-closing": "Closing message",
      };
      let person = 0;
      for (const node of nodes) {
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const cs = getComputedStyle(node);
        let label =
          labels[node.className] || node.textContent.trim().slice(0, 30);
        if (node.matches(".invitation-names>span:not(.invitation-ampersand)"))
          label = `Name ${++person}`;
        if (node.matches("dd,dt>span")) {
          const index = [...node.closest("dl").children].indexOf(
            node.closest("dl>div"),
          );
          label =
            ["Date", "Time", "Venue"][index] +
            (node.matches("dt>span") ? " label" : "");
        }
        const l = {
          ...layerDefaults(),
          label,
          text:
            cs.textTransform === "uppercase"
              ? node.textContent.toUpperCase()
              : node.textContent,
          x: r.left - bounds.left,
          y: r.top - bounds.top,
          w: r.width,
          h: r.height,
          font: cs.fontFamily.split(",")[0].replace(/["']/g, "").trim(),
          size: parseFloat(cs.fontSize),
          weight: parseFloat(cs.fontWeight) || 400,
          color: rgbHex(cs.color),
          align: ["left", "right"].includes(cs.textAlign)
            ? cs.textAlign
            : "center",
          leading: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) || 1.4,
          tracking: parseFloat(cs.letterSpacing) || 0,
          italic: cs.fontStyle === "italic",
        };
        if (l.type === "text") {
          l.x -= 1;
          l.w += 2;
        }
        if (
          node.matches(".invitation-names>span:not(.invitation-ampersand)") &&
          content.typography.arrangement !== "paired"
        ) {
          const parent = node.parentElement.getBoundingClientRect();
          l.x = parent.left - bounds.left;
          l.w = parent.width;
        }
        if (node.matches(".invitation-divider")) {
          l.type = "image";
          l.label = "Blessing divider";
          l.src = svgData(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l.w} ${l.h}" fill="${l.color}" stroke="${l.color}" stroke-width="1"><path d="M0 ${l.h / 2}h${l.w * 0.35}m${l.w * 0.3} 0H${l.w}"/><text x="${l.w / 2}" y="${l.h * 0.8}" text-anchor="middle" stroke="none" font-size="${l.h}">✦</text></svg>`,
          );
        }
        initial.layers.push(l);
      }
      for (const node of card.querySelectorAll(
        ".invitation-event-details svg",
      )) {
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const cs = getComputedStyle(node),
          copy = node.cloneNode(true);
        copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        copy.setAttribute("fill", "none");
        copy.setAttribute("stroke", cs.color);
        copy.setAttribute("stroke-width", cs.strokeWidth || "1.3");
        initial.layers.push({
          ...layerDefaults(),
          type: "image",
          label: "Detail icon",
          src: svgData(new XMLSerializer().serializeToString(copy)),
          x: r.left - bounds.left,
          y: r.top - bounds.top,
          w: r.width,
          h: r.height,
        });
      }
      initial.layers.forEach(
        (l, i) => (l.sourceKey = `template-${product.id}-${language}-${i}`),
      );
      $("#seed-container").innerHTML = "";
      return initial;
    }
    let addSection = "text";
    const addSections = ["text", "add", "photos", "qr"];
    function switchTab(tab) {
      if (tab === "insert") tab = addSection;
      const adding = addSections.includes(tab);
      if (adding) addSection = tab;
      const primary = adding ? "insert" : tab === "colours" ? "layers" : tab;
      $("#add-tools").hidden = !adding;
      $$("#add-tools [data-tab]").forEach((button) =>
        button.setAttribute("aria-pressed", String(button.dataset.tab === tab)),
      );
      const changed = $(`#${tab}-panel`)?.hidden !== false;
      studioTools?.onTabChange(tab);
      $$(".studio-tabs [data-tab]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.tab === primary)),
      );
      for (const name of [
        "layers",
        "add",
        "text",
        "photos",
        "qr",
        "colours",
        "details",
        "pages",
      ])
        $(`#${name}-panel`).hidden = name !== tab;
      enhanced?.tab(tab);
      // Replacement and QR actions can be launched from a hidden library on phones.
      if (compactStudio() && document.body.dataset.mobilePanel === "properties")
        enhanced?.mobile("tools");
      if (changed) scope.motion.enter($(`#${tab}-panel`), "tools");
    }
    scope.listen($("#workspace"), "click", (event) => {
      const b = event.target.closest("button");
      if (!b || !doc) return;
      if (b.dataset.tab) {
        switchTab(b.dataset.tab);
        return;
      }
      if (b.dataset.select) {
        select(b.dataset.select, {
          add: event.shiftKey,
          individual: event.altKey,
        });
        return;
      }
      if (b.dataset.visibility) {
        const l = doc.layers.find((l) => l.id === b.dataset.visibility);
        if (l.locked) {
          message("Unlock this layer before hiding it.");
          return;
        }
        record();
        l.hidden = !l.hidden;
        refresh();
        changed();
        return;
      }
      if (b.dataset.decoration !== undefined) {
        const d = decorations[Number(b.dataset.decoration)];
        addLayer({
          type: "image",
          label: d.label,
          src: d.src,
          w: d.w,
          h: d.h,
          x: (doc.width - d.w) / 2,
          y: (doc.height - d.h) / 2,
        });
        return;
      }
      if (b.dataset.action) {
        const l = current();
        if (!l) return;
        const a = b.dataset.action;
        if (l.locked && a !== "lock") return;
        if (a === "edit-qr") {
          studioTools.openQR(l);
          return;
        }
        if (a === "replace-photo") {
          studioTools.replacePhoto(l);
          return;
        }
        record();
        const index = doc.layers.indexOf(l);
        if (a === "bold") l.weight = l.weight >= 700 ? 400 : 700;
        if (a === "italic") l.italic = !l.italic;
        if (a === "underline") l.underline = !l.underline;
        if (a === "lock") l.locked = !l.locked;
        if (a === "center" && !l.positionLocked) l.x = (doc.width - l.w) / 2;
        if (a === "delete") {
          doc.layers.splice(index, 1);
          selected = null;
          selectedIds.clear();
        }
        if (a === "duplicate" && doc.layers.length < 150) {
          const copy = {
            ...clone(l),
            id: uid(),
            label: l.label + " copy",
            x: l.x + 18,
            y: l.y + 18,
          };
          doc.layers.push(copy);
          selected = copy.id;
          selectedIds = new Set([copy.id]);
        }
        if (a === "front" && index < doc.layers.length - 1)
          [doc.layers[index], doc.layers[index + 1]] = [
            doc.layers[index + 1],
            doc.layers[index],
          ];
        if (a === "back" && index > 0)
          [doc.layers[index], doc.layers[index - 1]] = [
            doc.layers[index - 1],
            doc.layers[index],
          ];
        refresh();
        changed();
      }
    });
    scope.listen($("#properties"), "input", (event) => {
      const el = event.target,
        key = el.dataset.prop,
        l = current();
      if (!key || !l || l.locked || event.defaultPrevented) return;
      if (l.positionLocked && ["x", "y", "w", "h", "rotation"].includes(key))
        return;
      if (el.dataset.recorded !== "true") {
        record();
        el.dataset.recorded = "true";
      }
      let value = el.type === "checkbox" ? el.checked : el.value;
      const limits = {
        x: [-9600, 9600],
        y: [-12800, 12800],
        w: [10, 9600],
        h: [10, 12800],
        size: [6, 960],
        rotation: [-360, 360],
        opacity: [0, 100],
        leading: [0.7, 3],
        tracking: [-40, 120],
        cropX: [0, 100],
        cropY: [0, 100],
        cropZoom: [1, 5],
        brightness: [0, 200],
        contrast: [0, 200],
        saturation: [0, 200],
        warmth: [0, 100],
        hue: [-180, 180],
        padding: [0, 100],
        outline: [0, 5],
        weight: [100, 900],
        curve: [-100, 100],
      };
      if (limits[key]) {
        if (value === "" || !Number.isFinite(Number(value))) return;
        value = clamp(Number(value), ...limits[key]);
        if (key === "opacity") value /= 100;
      }
      if (
        (key === "w" || key === "h") &&
        (l.qr || l.aspectLocked || l.photoFrame === "circle")
      ) {
        const ratio = l.qr || l.photoFrame === "circle" ? 1 : l.w / l.h;
        value = Math.max(l.qr ? 160 : 10, value);
        if (key === "w") l.h = value / ratio;
        else l.w = value * ratio;
      }
      if (l.qr && key === "opacity") value = 1;
      if (
        l.type === "image" &&
        !l.qr &&
        [
          "imageFit",
          "cropX",
          "cropY",
          "cropZoom",
          "brightness",
          "contrast",
          "saturation",
          "warmth",
          "hue",
        ].includes(key)
      )
        l.imageEditing = true;
      if (key === "text") l.runs = null;
      l[key] = value;
      if (key === "textPath" && value !== "none")
        l.h = Math.max(l.h, l.size * 4);
      if (key === "photoFrame" && value === "circle") {
        l.h = l.w;
        l.aspectLocked = true;
      }
      renderCanvas();
      changed();
      if (["photoFrame", "positionLocked"].includes(key)) {
        renderProperties();
        $(`[data-prop="${key}"]`)?.focus();
      }
      if (["w", "h", "photoFrame", "textPath"].includes(key))
        for (const prop of ["w", "h"]) {
          const input = $(`[data-prop="${prop}"]`);
          if (input && input !== el) input.value = Math.round(l[prop]);
        }
    });
    scope.listen($("#properties"), "focusout", (event) => {
      delete event.target.dataset.recorded;
    });
    scope.listen($("#paper-colour"), "change", (event) => {
      record();
      doc.background = event.target.value;
      renderCanvas();
      changed();
    });
    scope.listen($("#stage"), "pointerdown", (event) => {
      if (!doc || event.button !== 0 || event.defaultPrevented) return;
      const object = event.target.closest("[data-layer]");
      if (!object) {
        if (
          event.target === event.currentTarget ||
          event.target.classList.contains("studio-card")
        )
          select(null);
        return;
      }
      const id = object.dataset.layer,
        l = doc.layers.find((l) => l.id === id),
        resize = !!event.target.closest(".resize-handle");
      if (event.shiftKey) {
        select(id, {
          add: true,
          individual: event.altKey,
        });
        event.preventDefault();
        return;
      }
      if (!selectedIds.has(id)) {
        const ids =
          l.group && !event.altKey
            ? doc.layers.filter((n) => n.group === l.group).map((n) => n.id)
            : [id];
        selectedIds = new Set(ids);
      }
      selected = id;
      renderLayers();
      renderProperties();
      $$("#canvas-wrap .studio-object").forEach((n) =>
        n.classList.toggle("is-selected", selectedIds.has(n.dataset.layer)),
      );
      object.focus({
        preventScroll: true,
      });
      if (l.locked || l.positionLocked) return;
      event.preventDefault();
      drag = {
        id,
        x: event.clientX,
        y: event.clientY,
        start: clone(l),
        before: state(),
        touch: event.pointerType === "touch",
        resize,
        moved: false,
        el: object,
        peers: selectedLayers()
          .filter((n) => n.id !== id && !n.locked && !n.positionLocked)
          .map(clone),
      };
      object.setPointerCapture(event.pointerId);
    });
    let dragFrame = 0,
      dragEvent = null;
    function applyDrag(event) {
      if (!drag) return;
      const l = doc.layers.find((l) => l.id === drag.id),
        dx = (event.clientX - drag.x) / zoom,
        dy = (event.clientY - drag.y) / zoom;
      // A finger settling on a small, zoomed-out layer is still a tap.
      if (
        !drag.moved &&
        (drag.touch
          ? Math.hypot(dx, dy) * zoom < 5
          : Math.abs(dx) + Math.abs(dy) < 2)
      )
        return;
      if (!drag.moved) {
        undo.push(drag.before);
        if (undo.length > 60) undo.shift();
        redo = [];
        drag.moved = true;
      }
      if (drag.resize) {
        const angle = (-drag.start.rotation * Math.PI) / 180,
          rx = dx * Math.cos(angle) - dy * Math.sin(angle),
          ry = dx * Math.sin(angle) + dy * Math.cos(angle);
        l.w = clamp(drag.start.w + rx, 10, 9600);
        l.h = clamp(drag.start.h + ry, 10, 12800);
        if (
          event.shiftKey ||
          l.qr ||
          l.aspectLocked ||
          l.photoFrame === "circle"
        )
          l.h = (l.w * drag.start.h) / drag.start.w;
        if (l.qr) {
          l.w = Math.max(160, l.w);
          l.h = l.w;
        }
      } else {
        l.x = clamp(drag.start.x + dx, -l.w + 12, doc.width - 12);
        l.y = clamp(drag.start.y + dy, -l.h + 12, doc.height - 12);
        if (enhanced?.snapping() && Math.abs(l.x + l.w / 2 - doc.width / 2) < 5)
          l.x = (doc.width - l.w) / 2;
      }
      for (const start of drag.peers) {
        const peer = doc.layers.find((n) => n.id === start.id);
        peer.x = start.x + l.x - drag.start.x;
        peer.y = start.y + l.y - drag.start.y;
        const node = $(`#canvas-wrap [data-layer="${peer.id}"]`);
        if (node)
          Object.assign(node.style, {
            left: `${(peer.x / doc.width) * 100}%`,
            top: `${(peer.y / doc.height) * 100}%`,
          });
      }
      inspector?.syncPosition($("#properties"), l);
      Object.assign(drag.el.style, {
        left: `${(l.x / doc.width) * 100}%`,
        top: `${(l.y / doc.height) * 100}%`,
        width: `${(l.w / doc.width) * 100}%`,
        height: `${(l.h / doc.height) * 100}%`,
      });
    }
    scope.listen($("#stage"), "pointermove", (event) => {
      if (!drag) return;
      dragEvent = {
        clientX: event.clientX,
        clientY: event.clientY,
        shiftKey: event.shiftKey,
      };
      if (!dragFrame)
        dragFrame = scope.requestAnimationFrame(() => {
          dragFrame = 0;
          const next = dragEvent;
          dragEvent = null;
          if (next) applyDrag(next);
        });
    });
    function finishDrag() {
      if (!drag) return;
      scope.cancelAnimationFrame(dragFrame);
      dragFrame = 0;
      if (dragEvent) applyDrag(dragEvent);
      dragEvent = null;
      const moved = drag.moved;
      drag = null;
      refresh();
      if (moved) changed();
    }
    scope.listen($("#stage"), "pointerup", finishDrag);
    scope.listen($("#stage"), "pointercancel", finishDrag);
    scope.listen($("#stage"), "dblclick", (event) => {
      const el = event.target.closest("[data-layer]");
      if (el) {
        select(el.dataset.layer);
        if (compactStudio()) {
          enhanced?.mobile("properties");
          $('#properties [data-inspector-command="wording"]')?.click();
        } else $("#properties textarea")?.focus();
      }
    });
    function travel(direction) {
      const from = direction === "undo" ? undo : redo,
        to = direction === "undo" ? redo : undo;
      if (!from.length) return;
      to.push(state());
      doc = restoreState(from.pop());
      if (!doc.layers.some((l) => l.id === selected)) selected = null;
      refresh();
      changed();
    }
    scope.listen($("#undo"), "click", () => travel("undo"));
    scope.listen($("#redo"), "click", () => travel("redo"));
    scope.listen(window, "keydown", (event) => {
      if (
        event.defaultPrevented ||
        !doc ||
        scope.querySelector("dialog[open]") ||
        event.target.matches("input,textarea,select,[contenteditable=true]") ||
        event.target.isContentEditable
      )
        return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        travel(event.shiftKey ? "redo" : "undo");
        return;
      }
      if (
        event.target.matches("[data-layer]") &&
        event.target.dataset.layer !== selected
      )
        select(event.target.dataset.layer);
      const l = current();
      if (!l) return;
      if (event.key === "Escape") {
        select(null);
        return;
      }
      if (l.locked) return;
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        record();
        doc.layers = doc.layers.filter(
          (n) => !selectedIds.has(n.id) || n.locked,
        );
        selected = null;
        selectedIds.clear();
        refresh();
        changed();
      }
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)
      ) {
        event.preventDefault();
        record();
        const step = event.shiftKey ? 10 : 1;
        for (const item of selectedLayers().filter(
          (n) => !n.locked && !n.positionLocked,
        )) {
          item.x +=
            event.key === "ArrowLeft"
              ? -step
              : event.key === "ArrowRight"
                ? step
                : 0;
          item.y +=
            event.key === "ArrowUp"
              ? -step
              : event.key === "ArrowDown"
                ? step
                : 0;
        }
        refresh();
        changed();
      }
      if (
        event.target.matches("[data-layer]") &&
        ["Enter", " "].includes(event.key)
      ) {
        event.preventDefault();
        select(event.target.dataset.layer);
        if (compactStudio()) {
          enhanced?.mobile("properties");
          $('#properties [data-inspector-command="wording"]')?.click();
        } else $("#properties textarea")?.focus();
      }
    });
    scope.listen($("#zoom-in"), "click", () => {
      zoom = clamp(zoom + 0.1, compactStudio() ? 0.01 : 0.2, 2);
      fitted = false;
      applyZoom();
    });
    scope.listen($("#zoom-out"), "click", () => {
      const min = compactStudio() ? Math.min(zoom, fittedZoom(), 0.2) : 0.2;
      zoom = clamp(zoom - 0.1, min, 2);
      fitted = false;
      applyZoom();
    });
    scope.listen($("#zoom-fit"), "click", fit);
    function observeStage() {
      if (scope.disposed) return;
      let resizeFrame = 0;
      scope
        .observe(ResizeObserver, () => {
          if (resizeFrame) return;
          resizeFrame = scope.requestAnimationFrame(() => {
            resizeFrame = 0;
            if (doc && fitted && fittedZoom() !== zoom) fit();
          });
        })
        .observe($("#stage"));
    }
    scope.listen($("#preview-button"), "click", () => {
      persist();
      $("#preview-content").innerHTML = core.markup(doc);
      $(".preview-footnote").textContent =
        (params.has("edit")
          ? "Update cart to save these changes"
          : pending
            ? "Not saved in this browser"
            : "Saved in this browser") +
        " · Preview includes the Vizha watermark";
      $("#studio-preview").showModal();
      $("#close-preview").focus();
    });
    scope.listen($("#close-preview"), "click", () =>
      $("#studio-preview").close(),
    );
    scope.listen($("#studio-preview"), "close", () =>
      $("#preview-button").focus(),
    );
    scope.listen($("#studio-language"), "change", async (event) => {
      if (loadingLanguage) return;
      const next = event.target.value;
      if (!persist()) {
        event.target.value = language;
        message(
          "Your current changes could not be saved. Free browser storage before switching languages.",
          "error",
        );
        return;
      }
      loadingLanguage = true;
      event.target.disabled = true;
      const previous = language,
        previousDoc = doc;
      sessionLanguages.set(previous, clone(doc));
      try {
        language = next;
        doc =
          sessionLanguages.get(language) ||
          core.validate(invitation?.languageDrafts?.[language]) ||
          (!params.has("edit") &&
            (core.read(product.id, language) ||
              (await enhanced.recover(product.id, language)))) ||
          (await seed());
        selected = null;
        selectedIds.clear();
        undo = [];
        redo = [];
        studioTools.onDocumentChange();
        await enhanced?.opened();
        if (!persist()) throw Error("The language draft could not be saved.");
        syncRoute();
        refresh();
        fit();
        persist();
        message(
          `${languages[language]} draft opened. Wording is saved separately for each language.`,
        );
      } catch {
        language = previous;
        doc = previousDoc;
        event.target.value = language;
        message(
          "This language could not be opened. Your current design is safe.",
          "error",
        );
      } finally {
        loadingLanguage = false;
        event.target.disabled = false;
      }
    });
    function syncRoute() {
      params.set("design", product.id);
      params.set("language", language);
      history.replaceState(null, "", `?${params}`);
      $("#studio-language").value = language;
      $("#back-link").href = invitation?.cartRevision
        ? "/cart/"
        : `/e-invitations/?design=${product.id}&language=${language}`;
      const backLabel = invitation?.cartRevision
        ? "Back to cart"
        : "Back to design";
      $("#back-link span").textContent = backLabel;
      $("#back-link").setAttribute("aria-label", backLabel);
      $("#canvas-label").textContent = `${languages[language]} invitation`;
    }
    scope.listen(window, "beforeunload", (event) => {
      if (pending && !persist()) {
        event.preventDefault();
        event.returnValue = "";
      }
    });
    scope.listen(window, "pagehide", () => {
      if (doc && pending) persist();
    });
    inspector = services.VizhaInspector({
      getDoc: () => doc,
      current,
      selectedLayers,
      record,
      refresh,
      changed,
      message,
      renderCanvas,
      renderProperties,
    });
    enhanced = services.VizhaStudioAdvanced({
      isCartSession: () => params.has("edit"),
      addToCart: async () => {
        if (!doc || !invitation || loadingLanguage) return;
        try {
          if (!persist())
            throw Error(
              "Your changes could not be saved. Keep the studio open and free some browser storage, then try again.",
            );
          const button = $("#add-to-cart-button");
          if (button.disabled) return;
          button.disabled = true;
          button.setAttribute("aria-busy", "true");
          try {
            await cartStore.add(invitation);
          } finally {
            if (!scope.disposed) {
              button.disabled = false;
              button.setAttribute("aria-busy", "false");
            }
          }
          if (scope.disposed) return;
          try {
            cartStore.saveWorking(invitation);
          } catch {}
          scope.navigate("/cart/");
        } catch (error) {
          message(error.message, "error");
        }
      },
      getDoc: () => doc,
      current,
      selectedLayers,
      getSelected: () => selected,
      setSelection: (ids) => {
        selectedIds = new Set(ids);
        selected = ids.at(-1) || null;
        refresh();
      },
      replaceDoc: (d) => {
        doc = d;
        selected = null;
        selectedIds.clear();
        refresh();
        fit();
        changed();
      },
      select,
      addLayer,
      record,
      refresh,
      renderCanvas,
      renderLayers,
      renderProperties,
      changed,
      persist,
      message,
      switchTab,
      fit,
      uid,
      seed,
      getProduct: () => product,
      getZoom: () => zoom,
      setZoom: (z) => {
        zoom = clamp(z, 0.1, 3);
        fitted = false;
        applyZoom();
      },
      getLanguage: () => language,
    });
    services.VizhaEditor = enhanced;
    scope.expose("VizhaEditor", enhanced);
    studioTools = services.VizhaStudioTools({
      getDoc: () => doc,
      addLayer,
      record,
      refresh,
      changed,
      message,
      switchTab,
    });
    try {
      const catalogue = services.catalogue;
      product = catalogue.products.find(
        (p) => String(p.id) === (params.get("design") || "1101"),
      );
      if (!product)
        throw Error(
          "This invitation could not be found. Please choose a design from the collection.",
        );
      if (product.languages?.length) {
        if (!product.languages.includes(language))
          language = product.languages[0];
        for (const option of $("#studio-language").options)
          option.disabled = !product.languages.includes(option.value);
      }
      $("#design-title").textContent = product.name;
      document.title = `${product.name} · Vizha Studio`;
      if (params.has("edit")) {
        invitation = cartStore.working(params.get("edit"));
        if (
          !invitation ||
          invitation.design !== product.id ||
          invitation.language !== language
        )
          throw Error(
            "This editing session is unavailable. Reopen the invitation from your cart or personalize the design again.",
          );
        doc = invitation.document || (await seed());
      } else {
        doc =
          core.read(product.id, language) ||
          (await enhanced.recover(product.id, language)) ||
          (await seed());
        invitation = createInvitation(
          product.id,
          language,
          textSnapshot(services.InvitationPreview.content(product, language)),
        );
      }
      if (scope.disposed) return;
      await enhanced.opened();
      if (scope.disposed) return;
      switchTab("details");
      syncRoute();
      refresh({ canvas: false });
      fit();
      persist();
      $("#preview-button").disabled = false;
      $("#add-to-cart-button").disabled = false;
      $("#add-to-cart-button").textContent = invitation.cartRevision
        ? "Update cart"
        : "Add to cart";
      $("#workspace").setAttribute("aria-busy", "false");
      scope.requestAnimationFrame(observeStage);
    } catch (error) {
      if (scope.disposed) return;
      notify(error.message);
      $("#canvas-wrap").innerHTML =
        `<div class="studio-loading"><h2>We couldn’t open this design</h2><p>${esc(error.message)}</p><a href="/e-invitations/">Back to invitations</a></div>`;
      $("#save-status").textContent = "Design unavailable";
      $("#workspace").setAttribute("aria-busy", "false");
      $("#studio-language").disabled = true;
      $$("#add-panel button,#add-panel input").forEach(
        (el) => (el.disabled = true),
      );
    }
  })();
}
