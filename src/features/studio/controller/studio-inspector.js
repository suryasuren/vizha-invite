export default function initialize(scope, services) {
  services.VizhaInspector = function (api) {
    "use strict";

    const esc = (s) =>
      String(s ?? "").replace(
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
    const controls = services.VizhaInspectorControls(api);
    const live = () => scope.querySelector("#properties"),
      memory = new Map();
    let context = "",
      activeId = "",
      alignment = "page";
    const vector = (l) =>
      l?.type === "image" &&
      !l.qr &&
      (/\.svg(?:$|[?#])/.test(l.src) || /^data:image\/svg\+xml/.test(l.src));
    const kind = (l, list) =>
      list.length > 1
        ? "selection"
        : !l
          ? "canvas"
          : l.locked
            ? "locked"
            : l.type === "text"
              ? "text"
              : l.qr
                ? "qr"
                : l.photo
                  ? "photo"
                  : vector(l)
                    ? "vector"
                    : "artwork";
    const button = (action, label, extra = "") =>
      `<button type="button" data-tool="${action}" ${extra}>${label}</button>`;
    const prop = (key, label, value, type = "number", attrs = "") =>
      `<label><span>${label}</span><input data-prop="${key}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
    const field = (panel, key) =>
      panel.querySelector(`[data-prop="${key}"]`)?.closest("label");
    function section(id, title, open = true) {
      const n = document.createElement("details");
      n.className = "studio-section inspector-section";
      n.dataset.inspectorSection = id;
      n.open = open;
      n.innerHTML = `<summary>${title}</summary><div class="inspector-section-body"></div>`;
      return n;
    }
    function remember(panel, l, list) {
      if (!context) return;
      if (
        (l?.id !== activeId || kind(l, list) !== context) &&
        panel.contains(document.activeElement)
      )
        document.activeElement.blur();
      const state = new Map(
        [...panel.querySelectorAll("details[data-inspector-section]")].map(
          (n) => [n.dataset.inspectorSection, n.open],
        ),
      );
      memory.set(context, state);
    }
    function decorate(panel, l, list) {
      const type = kind(l, list);
      panel.dataset.kind = type;
      if (!l && list.length === 0) return;
      const heading = panel.querySelector(".selection-title");
      heading?.remove();
      const summary = document.createElement("div");
      summary.className = "inspector-object";
      summary.dataset.inspectorSection = "object";
      const title = list.length > 1 ? `${list.length} elements` : l.label;
      const meta =
        list.length > 1
          ? "Arrange your selection together"
          : l.locked
            ? "Locked layer"
            : l.type === "text"
              ? `${l.font} · ${Math.round(l.size * 10) / 10} px`
              : l.qr
                ? "QR code · square proportions"
                : `${l.photo ? "Photo" : vector(l) ? "Vector artwork" : "Illustration"}${l.sourceWidth ? " · " + l.sourceWidth + " × " + l.sourceHeight + " px" : ""}`;
      summary.innerHTML = `${l.type === "image" && list.length === 1 ? `<img src="${esc(l.src)}" alt="" class="inspector-thumbnail">` : `<span class="inspector-type-icon" aria-hidden="true">${list.length > 1 ? "▧" : "T"}</span>`}<div><strong>${esc(title)}</strong><small>${esc(meta)}</small></div>`;
      panel.prepend(summary);
      if (type === "locked") return;
      const items = [],
        take = (id, title, nodes, open = true) => {
          const s = section(id, title, open);
          for (const n of nodes.flat()) if (n) s.lastElementChild.append(n);
          items.push(s);
          return s;
        };
      const alignRef = panel.querySelector("#align-reference"),
        alignGrid = panel.querySelector(".align-grid");
      if (alignRef) {
        alignRef.value = list.length > 1 ? alignment : "page";
        alignRef.querySelector("[value=selection]").disabled = list.length < 2;
      }
      const alignIcons = {
        left: "M5 3v18M8 7h12M8 12h8M8 17h12",
        center: "M12 3v18M4 7h16M7 12h10M4 17h16",
        right: "M19 3v18M4 7h12M8 12h8M4 17h12",
        top: "M3 5h18M7 8v12M12 8v8M17 8v12",
        middle: "M3 12h18M7 4v16M12 7v10M17 4v16",
        bottom: "M3 19h18M7 4v12M12 8v8M17 4v12",
      };
      for (const b of alignGrid?.querySelectorAll("button") || []) {
        const k = b.dataset.align,
          label = b.textContent;
        b.setAttribute("aria-label", "Align " + label.toLowerCase());
        b.title = "Align " + label.toLowerCase();
        b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${alignIcons[k]}"/></svg>`;
        if (l.positionLocked && list.length === 1) b.disabled = true;
      }
      if (alignGrid)
        take("align", "Align on the invitation", [
          alignRef?.closest("label"),
          alignGrid,
        ]);
      if (type === "selection") {
        const remaining = [...panel.children].filter(
          (n) => n !== summary && !items.includes(n),
        );
        take("selection", "Selection actions", remaining);
        panel.replaceChildren(summary, ...items);
        restore(panel, type);
        return;
      }
      const positionGroup = field(panel, "x")?.closest(".property-group");
      const transform = [...panel.querySelectorAll("details")].find(
        (n) =>
          n.querySelector("summary")?.textContent === "Arrange & transform",
      );
      const opacity = field(panel, "opacity"),
        blend = panel.querySelector("#blend-mode")?.closest("label");
      const arrangeGroup = [...panel.querySelectorAll(".property-group")].find(
        (n) => n.querySelector("h3")?.textContent === "Arrange layer",
      );
      const rename = panel.querySelector(".layer-name-label");
      if (type === "text") {
        take("wording", "Wording", [field(panel, "text")]);
        const typography = panel.querySelector(".text-typography"),
          paragraph = panel.querySelector(".text-paragraph");
        take("typography", "Typography", [
          field(panel, "font"),
          field(panel, "weight"),
          field(panel, "size")?.closest(".property-row"),
          panel.querySelector(".format-buttons"),
        ]);
        if (paragraph) {
          paragraph.querySelector("h3")?.remove();
          take("paragraph", "Paragraph", [...paragraph.children]);
        }
        take(
          "appearance",
          "Opacity & blending",
          [opacity, blend, panel.querySelector(".text-opacity-range")],
          false,
        );
        typography?.remove();
      }
      if (positionGroup) {
        positionGroup.querySelector("h3")?.remove();
        const pos = take("position", "Position & size", [
          ...positionGroup.children,
        ]);
        for (const key of ["x", "y", "w", "h"]) {
          const label = field(pos, key);
          if (label?.querySelector("span"))
            label.querySelector("span").textContent =
              {
                x: "X",
                y: "Y",
                w: "Width",
                h: "Height",
              }[key] + " · px";
        }
        for (const key of ["aspectLocked", "positionLocked"]) {
          const label = field(panel, key);
          if (label && !pos.querySelector(`[data-prop="${key}"]`))
            pos.lastElementChild.append(label);
        }
        const flips = document.createElement("div");
        flips.className = "property-actions inspector-flips";
        flips.innerHTML =
          button(
            "flip-x",
            "↔ Flip",
            `aria-label="Flip horizontally"${l.qr || l.positionLocked ? " disabled" : ""}`,
          ) +
          button(
            "flip-y",
            "↕ Flip",
            `aria-label="Flip vertically"${l.qr || l.positionLocked ? " disabled" : ""}`,
          );
        if (!l.qr) pos.lastElementChild.append(flips);
      }
      if (type === "photo" || type === "artwork") {
        const crop = section("image", "Image", true);
        const body = crop.lastElementChild;
        if (l.photo) {
          body.append(field(panel, "photoFrame"), field(panel, "photoFit"));
          const replace = panel.querySelector("[data-action=replace-photo]");
          if (replace) body.append(replace);
          const background = panel.querySelector(
            "[data-tool=photo-background]",
          );
          if (background) body.append(background);
        } else
          body.innerHTML = `<label><span>Fit inside frame</span><select data-prop="imageFit">${[
            ["fill", "Stretch to frame"],
            ["contain", "Show whole image"],
            ["cover", "Fill & crop"],
          ]
            .map(
              ([v, t]) =>
                `<option value="${v}"${(l.imageFit || "fill") === v ? " selected" : ""}>${t}</option>`,
            )
            .join("")}</select></label>`;
        for (const [key, label, value, min, max, step] of [
          ["cropZoom", "Zoom inside frame", l.cropZoom || 1, 1, 5, 0.05],
          ["cropX", "Horizontal crop", l.cropX ?? 50, 0, 100, 1],
          ["cropY", "Vertical crop", l.cropY ?? 50, 0, 100, 1],
          ["brightness", "Brightness", l.brightness ?? 100, 0, 200, 1],
          ["contrast", "Contrast", l.contrast ?? 100, 0, 200, 1],
          ["saturation", "Saturation", l.saturation ?? 100, 0, 200, 1],
          ["warmth", "Sepia", l.warmth || 0, 0, 100, 1],
          ["hue", "Hue · degrees", l.hue || 0, -180, 180, 1],
        ]) {
          const row = document.createElement("div");
          row.className = "inspector-range";
          row.dataset.inspectorSection = "range-" + key;
          row.innerHTML =
            prop(
              key,
              label,
              value,
              "range",
              `min="${min}" max="${max}" step="${step}"`,
            ) +
            `<label class="inspector-range-value"><span class="sr-only">${label} value</span><input type="number" data-inspector-value="${key}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label} value"></label>`;
          body.append(row);
        }
        body.insertAdjacentHTML(
          "beforeend",
          `<div class="property-actions">${button("reset-crop", "Reset crop")}${button("reset-photo", "Reset adjustments")}</div>${button("raster", "Selective recolour / erase")}<p class="muted">Recolour or erase a chosen colour region. Your original stays available.</p>`,
        );
        if (l.label === "Original artwork")
          body.insertAdjacentHTML(
            "beforeend",
            '<p class="muted">This illustration is one image. Details inside it are not separate layers.</p>',
          );
        items.push(crop);
        take("appearance", "Opacity & blending", [opacity, blend]);
      }
      if (type === "vector") {
        take("appearance", "Artwork appearance", [opacity, blend]);
        const colour = section("vector", "Vector colours", true);
        colour.lastElementChild.innerHTML =
          button("colours-tab", "Edit artwork colours") +
          '<p class="muted">Change fills, outlines and shape colours in Colours.</p>';
        items.push(colour);
      }
      if (type === "qr") {
        const qr = section("qr", "QR code", true);
        const body = qr.lastElementChild;
        const edit = panel.querySelector("[data-action=edit-qr]"),
          dest = panel.querySelector(".qr-destination");
        if (edit) body.append(edit);
        if (dest) body.append(dest);
        body.insertAdjacentHTML(
          "beforeend",
          `<div class="inspector-qr-colour"><span style="background:${esc(l.qr.color)}" aria-hidden="true"></span><span>Code colour · ${esc(l.qr.color)}</span></div><p class="muted">Edit the QR code to change its colour and destination. Full opacity and a clear border keep it readable.</p>${button("qr-caption", "Add a scan caption")}${button("export", "Check QR in proof")}`,
        );
        items.push(qr);
      }
      if (arrangeGroup) {
        arrangeGroup.querySelector("h3")?.remove();
        const arrange = take(
          "arrange",
          "Arrange layer",
          [...arrangeGroup.children],
          false,
        );
        if (rename) arrange.lastElementChild.prepend(rename);
        arrange.lastElementChild.insertAdjacentHTML(
          "beforeend",
          `<div class="property-actions">${button("top", "Bring to front")}${button("bottom", "Send to back")}</div>`,
        );
      }
      if (type !== "text" && type !== "qr") {
        const other = section("source", "Original & replacement", false);
        other.lastElementChild.innerHTML =
          button("restore-art", "Restore original artwork") +
          button("replace-decoration", "Replace with artwork") +
          (l.originalAsset
            ? button("original-photo", "Download original")
            : "");
        items.push(other);
      }
      const extras = [...panel.querySelectorAll("details")].filter(
        (n) =>
          !items.includes(n) &&
          n !== transform &&
          !n.classList.contains("text-align-section") &&
          ["More text options", "Text on a path"].includes(
            n.querySelector("summary")?.textContent,
          ),
      );
      for (const extra of extras) {
        extra.dataset.inspectorSection =
          extra.querySelector("summary").textContent;
        extra.classList.add("inspector-section");
        items.push(extra);
      }
      const reset = document.createElement("div");
      reset.className = "inspector-reset";
      reset.dataset.inspectorSection = "reset";
      reset.innerHTML = button("reset-layer", "Reset this layer");
      const notice = document.createElement("p");
      notice.id = "inspector-overflow";
      notice.className = "tool-warning";
      notice.hidden = true;
      notice.setAttribute("role", "status");
      notice.textContent =
        "This wording extends beyond its box. Use Fit text or Expand text box in More text options.";
      panel.replaceChildren(summary, notice, ...items, reset);
      restore(panel, type);
    }
    function restore(panel, type) {
      controls.decorate(panel, api.current(), api.selectedLayers());
      for (const n of panel.querySelectorAll("details[data-inspector-section]"))
        if (memory.get(type)?.has(n.dataset.inspectorSection))
          n.open = memory.get(type).get(n.dataset.inspectorSection);
    }
    function syncDescription(panel, l) {
      if (!l || api.selectedLayers().length !== 1) return;
      const title = panel.querySelector(".inspector-object strong"),
        meta = panel.querySelector(".inspector-object small");
      if (title) title.textContent = l.label;
      if (meta && l.type === "text" && !l.locked)
        meta.textContent = `${l.font} · ${Math.round(l.size * 10) / 10} px`;
      const n = panel.querySelector("#inspector-overflow"),
        box = scope.querySelector(
          `#canvas-wrap [data-layer="${l.id}"] .studio-text-content`,
        );
      if (n)
        n.hidden = !(box && box.scrollHeight > l.h - (l.padding || 0) * 2 + 3);
    }
    function mounted(panel, l, list) {
      const type = kind(l, list);
      if (type !== context || l?.id !== activeId)
        scope.querySelector(".properties-panel").scrollTop = 0;
      context = type;
      activeId = l?.id || "";
      panel.dataset.kind = type;
      syncDescription(panel, l);
      controls.sync(panel, l);
    }
    function syncPosition(panel, l) {
      for (const key of ["x", "y", "w", "h", "rotation"]) {
        const n = panel.querySelector(`[data-prop="${key}"]`);
        if (n && document.activeElement !== n)
          n.value = Math.round(l[key] * 100) / 100;
      }
      controls.sync(panel, l);
    }
    scope.listen(live(), "change", (e) => {
      if (e.target.id === "align-reference") alignment = e.target.value;
    });
    scope.listen(live(), "input", (e) => {
      const key = e.target.dataset.inspectorValue;
      if (key) {
        const n = live().querySelector(`[data-prop="${key}"]`);
        if (e.target.value === "" || !Number.isFinite(Number(e.target.value)))
          return;
        n.value = e.target.value;
        n.dispatchEvent(
          new Event("input", {
            bubbles: true,
          }),
        );
      } else if (e.target.dataset.prop) {
        const n = live().querySelector(
          `[data-inspector-value="${e.target.dataset.prop}"]`,
        );
        if (n && n !== document.activeElement) n.value = e.target.value;
        syncDescription(live(), api.current());
      }
    });
    scope.listen(live(), "focusout", (e) => {
      const key = e.target.dataset.inspectorValue;
      if (key) {
        const n = live().querySelector(`[data-prop="${key}"]`);
        if (n) {
          e.target.value = n.value;
          delete n.dataset.recorded;
        }
      }
    });
    return {
      remember,
      decorate,
      mounted,
      syncPosition,
      positionToolbar: controls.positionToolbar,
    };
  };
}
