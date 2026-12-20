import { compactStudio } from "../studio-viewport.js";
import { notify } from "@/lib/notifications";
export default function initialize(scope, services) {
  services.VizhaInspectorControls = function (api) {
    "use strict";

    const $ = (s) => scope.querySelector(s),
      esc = (s) =>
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
    const svg = (p) =>
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
    const icons = {
      edit: "m4 16 12-12 4 4-12 12-5 1 1-5M14 6l4 4",
      copy: "M8 8h12v12H8zM4 16V4h12",
      left: "M4 5h16M4 10h11M4 15h16M4 20h11",
      center: "M4 5h16M7 10h10M4 15h16M7 20h10",
      right: "M4 5h16M9 10h11M4 15h16M9 20h11",
      justify: "M4 5h16M4 10h16M4 15h16M4 20h16",
      link: "m9 15 6-6M8 17l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2-1 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0",
      front: "M12 20V4m-6 6 6-6 6 6M5 3h14",
      back: "M12 4v16m-6-6 6 6 6-6M5 21h14",
      trash: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
      middle: "M3 12h18M7 4v16M12 7v10M17 4v16",
    };
    let unit = "px",
      cropId = null,
      cropDrag = null,
      frame = 0,
      fontTarget = null,
      fontDoc = null,
      fontTrigger = null;
    const factor = () => (unit === "in" ? 300 : unit === "mm" ? 300 / 25.4 : 1);
    function native(panel, key) {
      return panel.querySelector(`[data-prop="${key}"]`);
    }
    function send(key, value, event = "input") {
      const n = native($("#properties"), key);
      if (!n || n.disabled) return;
      n.value = value;
      n.dispatchEvent(
        new Event(event, {
          bubbles: true,
        }),
      );
    }
    function segment(select, options, name) {
      const wrap = document.createElement("div");
      wrap.className = "inspector-segments";
      wrap.setAttribute("role", "group");
      wrap.setAttribute("aria-label", name);
      wrap.innerHTML = options
        .map(
          ([v, label, icon]) =>
            `<button type="button" data-inspector-select="${select.id || select.dataset.prop}" data-value="${v}" aria-label="${label}" title="${label}" aria-pressed="${select.value === v}"${[...select.options].find((o) => o.value === v)?.disabled ? " disabled" : ""}>${icon ? svg(icons[icon]) : label}</button>`,
        )
        .join("");
      select.closest("label").hidden = true;
      select.closest("label").after(wrap);
      return wrap;
    }
    function tidyFields(panel) {
      for (const n of panel.querySelectorAll("input[type=number][data-prop]")) {
        if (
          n === document.activeElement ||
          n.value === "" ||
          !Number.isFinite(Number(n.value))
        )
          continue;
        const precision = ["leading", "tracking"].includes(n.dataset.prop)
          ? 3
          : 2;
        const value = String(Number(Number(n.value).toFixed(precision)));
        if (n.value !== value) n.value = value;
      }
      for (const n of panel.querySelectorAll("input[type=range]")) {
        const min = Number(n.min) || 0,
          max = Number(n.max) || 100;
        n.style.setProperty(
          "--range-fill",
          Math.max(
            0,
            Math.min(100, ((Number(n.value) - min) / (max - min)) * 100),
          ) + "%",
        );
      }
    }
    function decorate(panel, l, list) {
      if (!l || l.locked) return;
      const ref = panel.querySelector("#align-reference");
      if (ref)
        segment(
          ref,
          [
            ["selection", "To selection"],
            ["page", "To page"],
          ],
          "Alignment reference",
        );
      if (list.length !== 1) return;
      const section = (id) =>
        panel.querySelector(
          `[data-inspector-section="${id}"] .inspector-section-body`,
        );
      const wording = section("wording");
      if (wording) {
        wording.querySelector("label>span").classList.add("inspector-sr");
        wording.querySelector("textarea").rows = 2;
      }
      const family = native(panel, "font");
      if (family) {
        family.closest("label").hidden = true;
        const launch = document.createElement("button");
        launch.type = "button";
        launch.className = "inspector-font-button";
        launch.dataset.inspectorCommand = "fonts";
        launch.setAttribute("aria-haspopup", "dialog");
        launch.setAttribute("aria-label", "Choose font family");
        launch.title = "Search and preview font families";
        launch.innerHTML = `<span style="font-family:${esc(l.font)}">${esc(l.font)}</span><span aria-hidden="true">⌄</span>`;
        family.closest("label").after(launch);
        const size = native(panel, "size").closest("label"),
          weight = native(panel, "weight").closest("label"),
          colour = native(panel, "color").closest("label");
        const row = document.createElement("div");
        row.className = "inspector-type-row";
        row.dataset.inspectorSection = "type-size-weight";
        row.append(size, weight);
        launch.after(row);
        size.querySelector("span").textContent = "Font size in pixels";
        size.querySelector("span").classList.add("inspector-sr");
        weight.querySelector("span").textContent = "Font weight";
        weight.querySelector("span").classList.add("inspector-sr");
        native(panel, "size").title = "Font size in pixels";
        native(panel, "size").setAttribute("list", "studio-font-sizes");
        for (const r of section("typography").querySelectorAll(".property-row"))
          if (!r.children.length) r.remove();
        if (colour) {
          colour.classList.add("inspector-text-colour");
          panel.querySelector(".format-buttons").append(colour);
          colour.querySelector("span").classList.add("inspector-sr");
        }
        const align = native(panel, "align");
        segment(
          align,
          [
            ["left", "Align text left", "left"],
            ["center", "Align text centre", "center"],
            ["right", "Align text right", "right"],
            ["justify", "Justify text", "justify"],
          ],
          "Paragraph alignment",
        );
        const vertical = native(panel, "vertical")?.closest("label"),
          more = panel.querySelector(
            '[data-inspector-section="More text options"]>div',
          );
        if (vertical && more) more.prepend(vertical);
        panel.querySelector(".text-case-note")?.remove();
        for (const [key, label] of [
          ["leading", "Line height"],
          ["tracking", "Letter spacing"],
        ]) {
          const n = native(panel, key);
          n.closest("label").querySelector("span").textContent = label;
          n.title =
            key === "leading"
              ? "Line height as a multiple of the font size"
              : "Letter spacing in pixels";
        }
        for (const b of panel.querySelectorAll(
          ".format-buttons button,.text-case-controls button",
        ))
          b.title = b.getAttribute("aria-label") || b.textContent;
      }
      const appearance = section("appearance"),
        opacity = native(panel, "opacity");
      if (appearance && opacity) {
        let slider = panel.querySelector("#text-opacity-slider");
        if (!slider) {
          slider = document.createElement("input");
          slider.type = "range";
          slider.min = 0;
          slider.max = 100;
          slider.value = Math.round(l.opacity * 100);
          slider.dataset.inspectorOpacity = "true";
        }
        slider.setAttribute("aria-label", "Opacity");
        const old = slider.closest("label");
        slider.remove();
        old?.remove();
        const label = opacity.closest("label"),
          row = document.createElement("div");
        row.className = "inspector-opacity-row";
        row.dataset.inspectorSection = "opacity-controls";
        row.innerHTML = "<span>Opacity</span>";
        row.append(slider, label);
        label.querySelector("span").classList.add("inspector-sr");
        appearance.prepend(row);
        const blend = panel.querySelector("#blend-mode")?.closest("label");
        if (blend) {
          blend.classList.add("inspector-inline-field");
          for (const n of [...blend.childNodes])
            if (n.nodeType === 3) n.remove();
          const caption = document.createElement("span");
          caption.textContent = "Blend";
          blend.prepend(caption);
        }
        const hint = document.createElement("small");
        hint.className = "inspector-section-hint";
        hint.setAttribute("aria-hidden", "true");
        hint.textContent = Math.round(l.opacity * 100) + "%";
        appearance.parentElement.querySelector("summary").append(hint);
      }
      const pos = section("position");
      if (pos) {
        const units = document.createElement("label");
        units.className = "inspector-units";
        units.innerHTML = `<span>Units</span><select data-inspector-units aria-label="Position and size units"><option value="px">Pixels</option><option value="mm">Millimetres</option><option value="in">Inches</option></select>`;
        units.querySelector("select").value = unit;
        pos.prepend(units);
        for (const key of ["x", "y", "w", "h"]) {
          const n = native(pos, key),
            label = n.closest("label");
          label.classList.add("inspector-coordinate");
          label.querySelector("span").textContent = {
            x: "X",
            y: "Y",
            w: "W",
            h: "H",
          }[key];
          n.setAttribute(
            "aria-label",
            {
              x: "X position",
              y: "Y position",
              w: "Width",
              h: "Height",
            }[key] + " in pixels",
          );
          const proxy = document.createElement("input");
          proxy.type = "number";
          proxy.step = "0.01";
          proxy.dataset.geometryValue = key;
          proxy.setAttribute(
            "aria-label",
            {
              x: "X position",
              y: "Y position",
              w: "Width",
              h: "Height",
            }[key] +
              " in " +
              (unit === "in" ? "inches" : "millimetres"),
          );
          proxy.disabled = n.disabled;
          proxy.value = Number((l[key] / factor()).toFixed(3));
          proxy.hidden = unit === "px";
          n.hidden = unit !== "px";
          label.append(proxy);
        }
        const lock = native(pos, "aspectLocked")?.closest("label"),
          positionLock = native(pos, "positionLocked")?.closest("label");
        const locks = document.createElement("div");
        locks.className = "inspector-locks";
        locks.dataset.inspectorSection = "locks";
        if (lock) locks.append(lock);
        if (positionLock) locks.append(positionLock);
        pos.append(locks);
        pos.querySelector("[data-action=center]")?.remove();
        const rotation = native(pos, "rotation");
        rotation.closest(".property-row").classList.add("inspector-rotation");
        rotation.setAttribute("list", "studio-angle-values");
        const angles = document.createElement("select");
        angles.dataset.inspectorAngles = "true";
        angles.setAttribute("aria-label", "Common rotation angles");
        angles.disabled = !!l.positionLocked;
        angles.innerHTML =
          '<option value="">Angles</option>' +
          [
            0, 15, 30, 45, 60, 90, 120, 135, 150, 180, -15, -30, -45, -60, -90,
            -135,
          ]
            .map((v) => `<option value="${v}">${v}°</option>`)
            .join("");
        rotation.closest("label").after(angles);
        const note = document.createElement("small");
        note.className = "inspector-unit-note";
        note.textContent = "Physical size calculated at 300 dpi.";
        note.hidden = unit === "px";
        pos.append(note);
      }
      if (l.type === "text") {
        const wordingSection = panel.querySelector(
            "[data-inspector-section=wording]",
          ),
          positionSection = panel.querySelector(
            "[data-inspector-section=position]",
          );
        if (wordingSection && positionSection) {
          if (compactStudio())
            panel.querySelector(".inspector-object").after(wordingSection);
          else positionSection.after(wordingSection);
        }
        panel
          .querySelector(".inspector-object")
          .insertAdjacentHTML(
            "beforeend",
            `<button type="button" data-inspector-command="wording" aria-label="Edit wording" title="Edit wording">${svg(icons.edit)}</button>`,
          );
      }
      if (l.qr) {
        const swatch = panel.querySelector(".inspector-qr-colour");
        if (swatch)
          swatch.outerHTML = `<div class="inspector-qr-ink"><label><span>Code colour</span><input id="inspector-qr-ink" type="color" value="${esc(l.qr.color)}" aria-describedby="inspector-qr-error"></label><button type="button" data-inspector-command="qr-colour">Apply colour</button></div><p id="inspector-qr-error" role="alert" hidden></p>`;
      }
      const image = section("image");
      if (image) {
        const crop = document.createElement("button");
        crop.type = "button";
        crop.dataset.inspectorCommand = "crop";
        crop.className = "inspector-crop-toggle";
        crop.setAttribute("aria-pressed", String(cropId === l.id));
        crop.textContent = cropId === l.id ? "Done cropping" : "Crop on canvas";
        image.prepend(crop);
        const cropSettings = document.createElement("details");
        cropSettings.className = "inspector-crop-settings";
        cropSettings.dataset.inspectorSection = "crop-settings";
        cropSettings.open = cropId === l.id;
        cropSettings.innerHTML = "<summary>Crop & frame settings</summary>";
        const zoomRows = [...image.querySelectorAll(".inspector-range")].filter(
          (n) =>
            ["range-cropZoom", "range-cropX", "range-cropY"].includes(
              n.dataset.inspectorSection,
            ),
        );
        for (const key of ["photoFrame", "photoFit", "imageFit"]) {
          const f = native(image, key)?.closest("label");
          if (f) cropSettings.append(f);
        }
        cropSettings.append(...zoomRows);
        crop.after(cropSettings);
        const resetCrop = image.querySelector("[data-tool=reset-crop]");
        if (resetCrop) cropSettings.append(resetCrop);
      }
      tidyFields(panel);
    }
    const data = document.createElement("div");
    data.hidden = true;
    data.innerHTML =
      '<datalist id="studio-font-sizes">' +
      [8, 10, 12, 14, 16, 18, 24, 30, 36, 48, 60, 72, 96, 120]
        .map((v) => `<option value="${v}">`)
        .join("") +
      '</datalist><datalist id="studio-angle-values">' +
      [0, 45, 90, 135, 180, -45, -90]
        .map((v) => `<option value="${v}">`)
        .join("") +
      "</datalist>";
    scope.appendBody(data);
    const toolbar = document.createElement("div");
    toolbar.id = "studio-selection-tools";
    toolbar.hidden = true;
    toolbar.setAttribute("role", "group");
    toolbar.setAttribute("aria-label", "Selected element quick actions");
    toolbar.innerHTML = `<button type="button" data-inspector-command="edit" aria-label="Edit selected element" title="Edit">${svg(icons.edit)}</button><button type="button" data-action="duplicate" aria-label="Duplicate selected element" title="Duplicate">${svg(icons.copy)}</button><button type="button" data-tool="align" data-align="center" aria-label="Centre on page" title="Centre on page">${svg(icons.center)}</button><button type="button" data-tool="align" data-align="middle" aria-label="Middle of page" title="Middle of page">${svg(icons.middle)}</button><button type="button" data-action="front" aria-label="Bring forward" title="Bring forward">${svg(icons.front)}</button><button type="button" data-action="back" aria-label="Send backward" title="Send backward">${svg(icons.back)}</button><button type="button" data-action="delete" aria-label="Delete selected element" title="Delete">${svg(icons.trash)}</button>`;
    $(".canvas-panel").append(toolbar);
    function positionToolbar() {
      if (frame) return;
      frame = scope.requestAnimationFrame(() => {
        frame = 0;
        if (compactStudio()) {
          toolbar.hidden = true;
          return;
        }
        const l = api.current(),
          node = l && $(`#canvas-wrap [data-layer="${l.id}"]`);
        if (
          !node ||
          l.locked ||
          api.selectedLayers().length !== 1 ||
          scope.querySelector("dialog[open]") ||
          node.querySelector("[contenteditable=true]")
        ) {
          toolbar.hidden = true;
          return;
        }
        const stage = $("#stage").getBoundingClientRect();
        const r = node.getBoundingClientRect();
        const outside =
          r.right < stage.left ||
          r.left > stage.right ||
          r.bottom < stage.top ||
          r.top > stage.bottom;
        if (toolbar.hidden !== outside) toolbar.hidden = outside;
        if (outside) return;
        const width = toolbar.getBoundingClientRect().width;
        toolbar.style.left =
          Math.max(
            stage.left + 8,
            Math.min(stage.right - width - 8, r.left + (r.width - width) / 2),
          ) + "px";
        toolbar.style.top =
          Math.max(stage.top + 8, Math.min(stage.bottom - 44, r.top - 44)) +
          "px";
        for (const n of toolbar.querySelectorAll("[data-tool=align]"))
          if (n.disabled !== !!l.positionLocked)
            n.disabled = !!l.positionLocked;
      });
    }
    function sync(panel, l) {
      if (
        cropId &&
        (cropId !== l?.id ||
          l?.locked ||
          l?.positionLocked ||
          api.selectedLayers().length !== 1)
      ) {
        cropId = null;
        $("#stage").classList.remove("is-cropping");
      }
      if (!l) return;
      const hint = panel.querySelector(
        "[data-inspector-section=appearance] .inspector-section-hint",
      );
      if (hint) hint.textContent = Math.round(l.opacity * 100) + "%";
      for (const n of panel.querySelectorAll("[data-geometry-value]"))
        if (n !== document.activeElement)
          n.value = Number((l[n.dataset.geometryValue] / factor()).toFixed(3));
      for (const n of panel.querySelectorAll("[data-inspector-select]")) {
        const s =
          n.dataset.inspectorSelect === "align-reference"
            ? panel.querySelector("#align-reference")
            : native(panel, n.dataset.inspectorSelect);
        if (s)
          n.setAttribute("aria-pressed", String(s.value === n.dataset.value));
      }
      const font = panel.querySelector(".inspector-font-button span");
      if (font) {
        font.textContent = l.font;
        font.style.fontFamily = l.font;
      }
      const op = panel.querySelector("[data-inspector-opacity]");
      if (op) op.value = Math.round(l.opacity * 100);
      tidyFields(panel);
      positionToolbar();
    }
    function setCrop(on) {
      const l = api.current();
      if (!l || l.type !== "image" || l.qr || l.locked || l.positionLocked)
        return;
      cropId = on ? l.id : null;
      $("#stage").classList.toggle("is-cropping", !!cropId);
      if (on && compactStudio()) $('[data-mobile="canvas"]').click();
      api.renderProperties();
      api.message(
        on
          ? "Drag the image inside its frame. Use crop zoom for a closer view; choose Done cropping to finish."
          : "Crop finished.",
      );
    }
    const dialog = document.createElement("dialog");
    dialog.id = "studio-font-picker";
    dialog.setAttribute("aria-labelledby", "studio-font-picker-title");
    dialog.innerHTML =
      '<header><div><h2 id="studio-font-picker-title">Choose a font</h2><p>English and your invitation language</p></div><button type="button" data-close-fonts aria-label="Close font picker">×</button></header><label class="inspector-font-search"><span>Find a font</span><input type="search" id="inspector-font-query" placeholder="Search font families" autocomplete="off"></label><div id="inspector-font-list"></div><p id="inspector-font-status" role="status"></p>';
    scope.appendBody(dialog);
    let fontOptions = [];
    function fontList() {
      const q = $("#inspector-font-query").value.trim().toLowerCase(),
        groups = [...new Set(fontOptions.map((o) => o.group))],
        match = fontOptions.filter((o) => o.name.toLowerCase().includes(q));
      $("#inspector-font-list").innerHTML = groups
        .map((group) => {
          const items = match.filter((o) => o.group === group);
          return items.length
            ? `<section><h3>${esc(group)}</h3>${items.map((o) => `<button type="button" data-pick-font="${esc(o.name)}" aria-pressed="${api.current()?.font === o.name}"><strong style="font-family:${esc(o.name)}">${esc(group === "English" ? "Together with our families" : fontTarget?.text.slice(0, 40) || o.name)}</strong><span>${esc(o.name)}</span></button>`).join("")}</section>`
            : "";
        })
        .join("");
      $("#inspector-font-status").textContent = match.length
        ? ""
        : "No fonts match. Try another name.";
    }
    function openFonts(trigger) {
      fontTarget = api.current();
      fontDoc = api.getDoc();
      if (!fontTarget || fontTarget.locked || fontTarget.type !== "text")
        return;
      fontTrigger = trigger;
      fontOptions = [...native($("#properties"), "font").options].map((o) => ({
        name: o.value,
        group: o.parentElement.label || "Current font",
      }));
      $("#inspector-font-query").value = "";
      fontList();
      dialog.showModal();
      toolbar.hidden = true;
      $("#inspector-font-query").focus();
    }
    function closeFonts() {
      dialog.close();
      const trigger = fontTrigger?.isConnected
        ? fontTrigger
        : $("#properties [data-inspector-command=fonts]");
      trigger?.focus({
        preventScroll: true,
      });
      positionToolbar();
    }
    scope.listen(
      dialog.querySelector("[data-close-fonts]"),
      "click",
      closeFonts,
    );
    scope.listen(dialog, "keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeFonts();
      }
    });
    scope.listen(dialog, "close", () => {
      if (fontTrigger?.isConnected)
        fontTrigger.focus({
          preventScroll: true,
        });
      positionToolbar();
    });
    scope.listen($("#inspector-font-query"), "input", fontList);
    scope.listen(dialog, "click", async (e) => {
      const b = e.target.closest("[data-pick-font]");
      if (!b) return;
      const target = fontTarget,
        d = fontDoc;
      b.disabled = true;
      $("#inspector-font-status").textContent = "Loading font…";
      try {
        await document.fonts.load(
          `400 24px "${b.dataset.pickFont}"`,
          target.text || "A",
        );
        if (api.getDoc() !== d || api.current()?.id !== target.id) {
          dialog.close();
          return;
        }
        api.record();
        target.font = b.dataset.pickFont;
        api.refresh();
        api.changed();
        closeFonts();
      } catch {
        $("#inspector-font-status").textContent =
          "This font could not load. Please try again.";
      } finally {
        b.disabled = false;
      }
    });
    scope.listen($("#workspace"), "click", (e) => {
      const b = e.target.closest(
        "[data-inspector-select],[data-inspector-command]",
      );
      if (!b || b.disabled) return;
      if (b.dataset.inspectorSelect) {
        const s =
          b.dataset.inspectorSelect === "align-reference"
            ? $("#align-reference")
            : native($("#properties"), b.dataset.inspectorSelect);
        s.value = b.dataset.value;
        s.dispatchEvent(
          new Event(s.id === "align-reference" ? "change" : "input", {
            bubbles: true,
          }),
        );
        sync($("#properties"), api.current());
        return;
      }
      if (b.dataset.inspectorCommand === "wording") {
        const d = $("#properties [data-inspector-section=wording]");
        d.open = true;
        d.querySelector("textarea").focus();
      }
      if (b.dataset.inspectorCommand === "qr-colour") {
        const l = api.current(),
          input = $("#inspector-qr-ink"),
          error = $("#inspector-qr-error");
        try {
          const qr = services.VizhaQR.generate({
            ...l.qr,
            color: input.value,
          });
          api.record();
          l.qr = qr.config;
          l.src = qr.src;
          api.refresh();
          api.changed();
        } catch (err) {
          error.hidden = false;
          error.textContent = err.message;
          notify(err.message);
          input.setAttribute("aria-invalid", "true");
          input.focus();
        }
      }
      if (b.dataset.inspectorCommand === "fonts") openFonts(b);
      if (b.dataset.inspectorCommand === "crop") setCrop(!cropId);
      if (b.dataset.inspectorCommand === "edit") {
        const l = api.current();
        if (l.type === "text") {
          $("[data-tool=inline-text]")?.click();
          positionToolbar();
        } else if (l.qr) {
          $("#properties [data-action=edit-qr]")?.click();
        } else setCrop(!cropId);
      }
    });
    scope.listen($("#properties"), "change", (e) => {
      if (e.target.matches("[data-inspector-units]")) {
        unit = e.target.value;
        api.renderProperties();
        $("#properties [data-inspector-units]").focus({
          preventScroll: true,
        });
      }
      if (
        e.target.matches("[data-inspector-angles]") &&
        e.target.value !== ""
      ) {
        send("rotation", e.target.value);
        delete native($("#properties"), "rotation").dataset.recorded;
        e.target.value = "";
      }
    });
    scope.listen($("#properties"), "input", (e) => {
      if (
        e.target.dataset.geometryValue &&
        e.target.value !== "" &&
        Number.isFinite(Number(e.target.value))
      )
        send(e.target.dataset.geometryValue, Number(e.target.value) * factor());
      if (e.target.hasAttribute("data-inspector-opacity"))
        send("opacity", e.target.value);
      sync($("#properties"), api.current());
    });
    scope.listen($("#properties"), "focusout", (e) => {
      scope.queueMicrotask(() => tidyFields($("#properties")));
      const key =
        e.target.dataset.geometryValue ||
        (e.target.hasAttribute("data-inspector-opacity") ? "opacity" : null);
      if (key) {
        const n = native($("#properties"), key);
        if (n) delete n.dataset.recorded;
        sync($("#properties"), api.current());
      }
    });
    const stage = $("#stage");
    scope.listen(
      stage,
      "pointerdown",
      (e) => {
        if (!cropId || e.button !== 0 || e.target.closest(".resize-handle"))
          return;
        const l = api.current(),
          node = e.target.closest("[data-layer]");
        if (
          !l ||
          l.locked ||
          l.positionLocked ||
          api.selectedLayers().length !== 1 ||
          l.id !== cropId ||
          node?.dataset.layer !== cropId
        )
          return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const r = node.getBoundingClientRect(),
          img = node.querySelector("img"),
          scale = Math.max(
            r.width / (img?.naturalWidth || r.width),
            r.height / (img?.naturalHeight || r.height),
          ),
          zoom = Math.max(l.cropZoom || 1, 1.05),
          overflowX = Math.max(
            1,
            (img?.naturalWidth || r.width) * scale * zoom - r.width,
          ),
          overflowY = Math.max(
            1,
            (img?.naturalHeight || r.height) * scale * zoom - r.height,
          );
        cropDrag = {
          id: l.id,
          x: e.clientX,
          y: e.clientY,
          cropX: l.cropX ?? 50,
          cropY: l.cropY ?? 50,
          w: overflowX,
          h: overflowY,
          moved: false,
        };
        node.setPointerCapture(e.pointerId);
      },
      true,
    );
    scope.listen(
      stage,
      "pointermove",
      (e) => {
        if (!cropDrag) return;
        const l = api.current();
        if (l?.id !== cropDrag.id || l.locked || l.positionLocked) {
          cropDrag = null;
          return;
        }
        const dx = e.clientX - cropDrag.x,
          dy = e.clientY - cropDrag.y;
        if (Math.abs(dx) + Math.abs(dy) < 2 && !cropDrag.moved) return;
        if (!cropDrag.moved) {
          api.record();
          cropDrag.moved = true;
        }
        l.imageEditing = true;
        if (l.photo) l.photoFit = "cover";
        else l.imageFit = "cover";
        l.cropZoom = Math.max(l.cropZoom || 1, 1.05);
        l.cropX = Math.max(
          0,
          Math.min(100, cropDrag.cropX - (dx / cropDrag.w) * 100),
        );
        l.cropY = Math.max(
          0,
          Math.min(100, cropDrag.cropY - (dy / cropDrag.h) * 100),
        );
        api.renderCanvas();
        for (const key of ["cropX", "cropY"]) {
          const n = native($("#properties"), key);
          if (n) n.value = l[key];
          const v = $(`[data-inspector-value="${key}"]`);
          if (v) v.value = Math.round(l[key]);
        }
        api.changed();
        e.stopImmediatePropagation();
      },
      true,
    );
    function finishCrop() {
      if (!cropDrag) return;
      cropDrag = null;
      api.renderProperties();
    }
    scope.listen(stage, "pointerup", finishCrop, true);
    scope.listen(stage, "pointercancel", finishCrop, true);
    scope.listen(
      document,
      "keydown",
      (e) => {
        if (
          e.key === "Escape" &&
          cropId &&
          !scope.querySelector("dialog[open]")
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
          setCrop(false);
        }
      },
      true,
    );
    scope.listen(stage, "scroll", positionToolbar, {
      passive: true,
    });
    scope.listen(window, "resize", positionToolbar, {
      passive: true,
    });
    return {
      decorate,
      sync,
      positionToolbar,
    };
  };
}
