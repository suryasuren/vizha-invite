import { notify } from "@/lib/notifications";
export default function initialize(scope, services) {
  services.VizhaStudioAdvanced = function (api) {
    "use strict";

    const $ = (s) => scope.querySelector(s),
      $$ = (s) => [...scope.querySelectorAll(s)],
      core = services.VizhaStudio;
    const initialNodes = new Set($$("*"));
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
    const copy = (x) => JSON.parse(JSON.stringify(x)),
      num = (n, a, b) => Math.max(a, Math.min(b, Number(n) || 0));
    const button = (action, label, attrs = "") =>
      `<button type="button" data-tool="${action}" ${attrs}>${label}</button>`;
    const input = (id, label, value, type = "text", attrs = "") =>
      `<label class="tool-field" for="${id}">${label}<input id="${id}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
    const prop = (key, label, value, type = "number", attrs = "") =>
      `<label><span>${label}</span><input data-prop="${key}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
    const select = (id, label, values, value) =>
      `<label class="tool-field" for="${id}">${label}<select id="${id}">${values.map(([v, t]) => `<option value="${v}"${v === value ? " selected" : ""}>${t}</option>`).join("")}</select></label>`;
    const group = (title, body, open = false) =>
      `<details class="studio-section"${open ? " open" : ""}><summary>${title}</summary><div>${body}</div></details>`;
    let tabName = "layers",
      conflict = false,
      lastSaved = "",
      snapshotTimer,
      original = null,
      clipboard = [],
      copiedStyle = null,
      pan = null,
      hand = false,
      guide = false,
      snap = true,
      colourSource = "",
      assetTarget = null;
    let recent = [];
    try {
      const saved = JSON.parse(
        localStorage.getItem("vizha-studio-swatches") || "[]",
      );
      if (Array.isArray(saved))
        recent = saved
          .filter((c) => typeof c === "string" && /^#[\da-f]{6}$/i.test(c))
          .slice(0, 16);
    } catch {}
    const palettes = [
      ["Maroon & gold", ["#681f35", "#b58d48", "#fbf5e7"]],
      ["Garden ivory", ["#315c49", "#c8a66a", "#fffaf0"]],
      ["Rose ceremony", ["#8c455d", "#d9a6ad", "#fff3ee"]],
      ["Midnight gold", ["#182c3c", "#cba55c", "#f5e7cb"]],
    ];
    try {
      const saved = JSON.parse(
        localStorage.getItem("vizha-studio-palettes-v1") || "[]",
      );
      if (Array.isArray(saved))
        for (const p of saved.slice(0, 12))
          if (
            Array.isArray(p) &&
            typeof p[0] === "string" &&
            Array.isArray(p[1]) &&
            p[1].length === 3 &&
            p[1].every((c) => /^#[\da-f]{6}$/i.test(c))
          )
            palettes.push([p[0].slice(0, 40), p[1]]);
    } catch {}
    function mutate(fn, label) {
      if (!api.getDoc()) return;
      const active = document.activeElement,
        region = active?.closest('[id$="-panel"],#properties'),
        key = active?.id
          ? "#" + CSS.escape(active.id)
          : active?.dataset.tool
            ? '[data-tool="' + active.dataset.tool + '"]'
            : null;
      api.record();
      fn();
      api.refresh();
      api.changed();
      if (region && key)
        region.querySelector(key)?.focus({
          preventScroll: true,
        });
      if (label) api.message(label);
    }
    function error(e) {
      api.message(e.message || String(e), "error");
      const target = $("#tool-error");
      if (target) {
        target.textContent = e.message || String(e);
        target.hidden = false;
      }
    }
    function remember(c) {
      recent = [c, ...recent.filter((v) => v !== c)].slice(0, 16);
      try {
        localStorage.setItem("vizha-studio-swatches", JSON.stringify(recent));
      } catch {}
    }
    const dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open("vizha-studio-library", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("projects", {
          keyPath: "id",
        });
        req.result.createObjectStore("assets", {
          keyPath: "id",
        });
      };
      req.onsuccess = () => {
        req.result.onversionchange = () => req.result.close();
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    });
    scope.onDispose(() => {
      void dbPromise.then(
        (database) => database.close(),
        () => {},
      );
    });
    async function db(method, value, store = "projects") {
      const database = await dbPromise;
      return new Promise((resolve, reject) => {
        const tx = database.transaction(
            store,
            ["getAll", "get"].includes(method) ? "readonly" : "readwrite",
          ),
          req = tx.objectStore(store)[method](value);
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
      });
    }
    dbPromise.catch(() => {});
    function dialog(title, body) {
      const d = $("#studio-dialog");
      d.querySelector("h2").textContent = title;
      $("#studio-dialog-body").innerHTML = body;
      d.returnFocus = document.activeElement;
      d.returnRegion = document.activeElement?.closest(
        '[id$="-panel"],#properties',
      )?.id;
      if (!d.open) d.showModal();
      $("#dialog-close").focus();
      return d;
    }
    function closeDialog() {
      const d = $("#studio-dialog");
      d.close();
    }
    function download(blob, name) {
      const url = scope.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      scope.setTimeout(() => scope.revokeObjectURL(url), 30000);
    }
    function mobile(panel) {
      document.body.dataset.mobilePanel = panel;
      $$("[data-mobile]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.mobile === panel)),
      );
      const target =
        panel === "tools"
          ? $(".library-panel")
          : panel === "properties"
            ? $(".properties-panel")
            : $("#stage");
      target?.focus({
        preventScroll: true,
      });
    }
    for (const [id, label] of [
      ["details", "Details"],
      ["colours", "Colours"],
      ["pages", "Pages"],
      ["projects", "Projects"],
    ]) {
      $(".studio-tabs").insertAdjacentHTML(
        "beforeend",
        `<button type="button" data-tab="${id}" aria-pressed="false" aria-controls="${id}-panel">${label}</button>`,
      );
      $(".library-bottom").insertAdjacentHTML(
        "beforebegin",
        `<section id="${id}-panel" hidden></section>`,
      );
    }
    $(".studio-header").insertAdjacentHTML(
      "beforeend",
      button(
        "add-to-cart",
        "Add to cart",
        'id="add-to-cart-button" class="primary" disabled',
      ) + button("help", "Help", 'class="studio-help-button"'),
    );
    $("#preview-button").classList.remove("primary");
    $(".canvas-toolbar").innerHTML =
      '<span id="canvas-label">Your invitation</span><div class="canvas-tools">' +
      button("select-mode", "Select", 'aria-pressed="true"') +
      button("pan-mode", "Pan", 'aria-pressed="false"') +
      button("guides", "Guides", 'aria-pressed="false"') +
      '</div><span id="canvas-hint">Select an element to edit</span>';
    $(".zoom-controls").insertAdjacentHTML(
      "beforeend",
      button("zoom-100", "100%", 'aria-label="View at 100 percent"'),
    );
    $(".canvas-footer").insertAdjacentHTML(
      "beforebegin",
      '<div id="page-strip" class="page-strip" aria-label="Invitation pages"></div>',
    );
    $("body").insertAdjacentHTML(
      "beforeend",
      '<nav class="studio-mobile-nav" aria-label="Studio areas"><button data-mobile="canvas" aria-pressed="true">Canvas</button><button data-mobile="tools" aria-pressed="false">Tools</button><button data-mobile="properties" aria-pressed="false">Properties</button></nav><dialog id="studio-dialog" aria-labelledby="studio-dialog-heading"><header><h2 id="studio-dialog-heading"></h2><button id="dialog-close" type="button" aria-label="Close dialog">×</button></header><div id="studio-dialog-body"></div></dialog><input type="file" id="project-import" accept=".json,application/json" hidden><input type="file" id="svg-import" accept=".svg,image/svg+xml" hidden><p id="selection-status" class="visually-hidden" role="status"></p>',
    );
    $(".library-bottom").insertAdjacentHTML(
      "beforeend",
      button("help", "Help & keyboard shortcuts", 'class="library-help"'),
    );
    $(".library-panel").tabIndex = -1;
    $(".properties-panel").tabIndex = -1;
    const insertedNodes = $$("*").filter((node) => !initialNodes.has(node));
    scope.onDispose(() => insertedNodes.forEach((node) => node.remove()));
    scope.listen($("#dialog-close"), "click", closeDialog);
    scope.listen($("#studio-dialog"), "close", () => {
      const d = $("#studio-dialog");
      if (d.returnFocus?.isConnected) d.returnFocus.focus();
      else
        (d.returnRegion
          ? scope
              .getElementById(d.returnRegion)
              ?.querySelector("button,input,select")
          : null
        )?.focus?.();
    });
    $$("[data-mobile]").forEach((b) =>
      scope.listen(b, "click", () => mobile(b.dataset.mobile)),
    );
    document.body.dataset.mobilePanel = "canvas";
    function swatches(colors) {
      return `<div class="swatches">${[...new Set(colors)]
        .filter((c) => /^#[\da-f]{6}$/i.test(c))
        .map((c) =>
          button(
            "swatch",
            `<span style="background:${c}"></span>`,
            `data-colour="${c}" aria-label="Use colour ${c}" title="${c}"`,
          ),
        )
        .join("")}</div>`;
    }
    function svgText(l) {
      if (!l?.src?.startsWith("data:image/svg+xml")) return null;
      try {
        return l.src.includes(";base64,")
          ? atob(l.src.split(",")[1])
          : decodeURIComponent(l.src.slice(l.src.indexOf(",") + 1));
      } catch {
        return null;
      }
    }
    function svgColours(l) {
      return [...new Set((svgText(l) || "").match(/#[\da-f]{6}\b/gi) || [])];
    }
    function colourable(l) {
      return (
        !l.locked && !l.photo && !l.qr && (l.type === "text" || !!svgText(l))
      );
    }
    function usedColours() {
      return [
        api.getDoc().background,
        ...api
          .getDoc()
          .layers.flatMap((l) =>
            l.type === "text" ? [l.color] : svgColours(l),
          ),
      ];
    }
    function renderColours() {
      const l = api.current(),
        d = api.getDoc(),
        colors = svgColours(l),
        target = l ? l.label : "Paper / canvas";
      if (!colors.includes(colourSource)) colourSource = colors[0] || "";
      $("#colours-panel").innerHTML =
        `<div class="panel-intro"><h2>Colours</h2><p>Make the invitation feel like your celebration.</p></div><div class="target-label">Editing <strong>${esc(target)}</strong></div>${l?.qr ? '<p class="muted">Use the QR tool to change its colour and check contrast.</p>' : l?.photo ? '<p class="muted">Use Photo adjustments in Properties. To change an area, open Selective recolour.</p>' : l && !colourable(l) ? '<p class="muted">This artwork is a flattened image. Use Selective recolour in Properties, or select a separate decoration.</p>' : ""}
 ${
   !l || colourable(l)
     ? `${colors.length ? '<h3>Artwork colours</h3><div class="swatches">' + colors.map((c) => button("source-colour", `<span style="background:${c}"></span>`, `data-colour="${c}" aria-pressed="${colourSource === c}" aria-label="Edit artwork colour ${c}"`)).join("") + "</div>" : ""}
 <div class="colour-entry">${input("studio-colour", "Colour", l?.type === "text" ? l.color : colourSource || d.background, "color")}${input("colour-hex", "HEX", l?.type === "text" ? l.color : colourSource || d.background, "text", 'maxlength="7" pattern="#[0-9a-fA-F]{6}"')}</div>
 ${button("apply-colour", "Apply colour")}${button("eyedropper", "Pick from screen")}${button("canvas-picker", "Pick from invitation")}${
   colors.length
     ? group(
         "Artwork stroke & corners",
         input(
           "art-stroke",
           "Stroke width",
           2,
           "number",
           "min=0 max=30 step=0.5",
         ) +
           input(
             "art-corner",
             "Rectangle corner radius",
             8,
             "number",
             "min=0 max=100",
           ) +
           select(
             "art-stroke-style",
             "Stroke style",
             [
               ["solid", "Solid"],
               ["dashed", "Dashed"],
               ["dotted", "Dotted"],
             ],
             "solid",
           ) +
           button("art-shape-style", "Apply stroke / corners"),
       )
     : ""
 }
 ${group("Exact colour values", input("colour-rgb", "RGB (0–255)", "104, 31, 53") + button("apply-rgb", "Apply RGB") + input("colour-hsl", "HSL (hue, saturation %, lightness %)", "342, 54, 26") + button("apply-hsl", "Apply HSL"))}
 <h3>Colours in this design</h3>${swatches(usedColours())}<h3>Recent colours</h3>${swatches(recent)}
 ${group(
   "Replace matching colours",
   input("replace-from", "Replace colour", l?.color || "#681f35", "color") +
     input("replace-to", "With colour", "#315c49", "color") +
     select(
       "replace-scope",
       "Apply to",
       [
         ["selection", "Selected elements"],
         ["page", "This page"],
       ],
       "selection",
     ) +
     button("replace-colour", "Preview replacement"),
 )}
 ${
   !l
     ? group(
         "Paper gradient",
         select(
           "gradient-type",
           "Style",
           [
             ["linear", "Linear"],
             ["radial", "Radial"],
           ],
           "linear",
         ) +
           input("gradient-start", "Start", d.background, "color") +
           input("gradient-end", "End", "#ffffff", "color") +
           input(
             "gradient-angle",
             "Angle",
             135,
             "number",
             'min="0" max="360"',
           ) +
           button("gradient", "Apply gradient") +
           button("solid", "Use solid colour"),
       )
     : ""
 }
 <h3>Vizha palettes</h3>${palettes.map(([name, cs], i) => button("palette", `<span class="palette-dots">${cs.map((c) => `<i style="background:${c}"></i>`).join("")}</span>${esc(name)}`, `data-index="${i}" class="palette-choice"`)).join("")}
 <p class="muted">Palettes affect editable text, vector artwork and paper. Photos, QR codes and watermarks are protected.</p>`
     : ""
 }
 ${l?.type === "image" ? button("extract-palette", "Extract palette from image") : ""}${button("paper-target", "Edit paper background")}${button("save-palette", "Save a custom palette")}`;
    }
    function applyColour(c) {
      if (!/^#[\da-f]{6}$/i.test(c))
        throw Error("Enter a six-digit HEX colour, such as #681f35.");
      const l = api.current();
      if (l && !colourable(l))
        throw Error(
          "Select editable text or vector artwork, or choose the paper background.",
        );
      mutate(() => {
        if (!l) {
          api.getDoc().background = c;
          api.getDoc().gradient = null;
        } else if (colourable(l)) {
          if (l.type === "text") l.color = c;
          else {
            const raw = svgText(l),
              from = colourSource || svgColours(l)[0];
            if (!from)
              throw Error("This artwork has no editable solid colours.");
            l.originalSrc ||= l.src;
            l.src = toSVG(raw.replace(new RegExp(from, "gi"), c));
            colourSource = c;
          }
        }
      }, "Colour applied.");
      remember(c);
      renderColours();
    }
    const toSVG = (raw) =>
      "data:image/svg+xml;charset=utf-8," + encodeURIComponent(raw);
    function replaceColour(d, from, to, scope) {
      for (const l of d.layers) {
        if (!colourable(l) || (scope && !scope.includes(l.id))) continue;
        if (l.type === "text") {
          if (l.color.toLowerCase() === from.toLowerCase()) l.color = to;
          if (l.runs)
            l.runs.forEach((r) => {
              if (r.color?.toLowerCase() === from.toLowerCase()) r.color = to;
            });
        } else {
          l.originalSrc ||= l.src;
          l.src = toSVG(svgText(l).replace(new RegExp(from, "gi"), to));
        }
      }
      if (!scope && d.background.toLowerCase() === from.toLowerCase())
        d.background = to;
    }
    function paletteDocument(index) {
      const d = copy(api.getDoc()),
        cs = palettes[index][1];
      d.background = cs[2];
      d.gradient = null;
      for (const l of d.layers) {
        if (!colourable(l)) continue;
        if (l.type === "text") {
          l.color = cs[0];
          if (l.runs) l.runs.forEach((r) => (r.color = cs[0]));
        } else {
          let raw = svgText(l);
          const replacements = new Map(
            svgColours(l).map((c) => [
              c.toLowerCase(),
              l.label === "Paper artwork" ? cs[2] : cs[1],
            ]),
          );
          raw = raw.replace(
            /#[\da-f]{6}\b/gi,
            (c) => replacements.get(c.toLowerCase()) || c,
          );
          l.originalSrc ||= l.src;
          l.src = toSVG(raw);
        }
      }
      return d;
    }
    function previewChange(title, d) {
      dialog(
        title,
        `<div class="change-preview">${core.markup(d)}</div><p>Check the result before applying. You can undo this change.</p>${button("confirm-change", "Apply changes", 'class="primary"')}`,
      );
      $("#studio-dialog").proposed = d;
    }
    function renderDetails() {
      const d = api.getDoc();
      $("#details-panel").innerHTML =
        `<div class="panel-intro"><h2>Your celebration</h2><p>Edit the wording here, then fine-tune it on the canvas.</p></div>${d.layers
          .filter((l) => l.type === "text" && !l.hidden)
          .map(
            (l) =>
              `<label class="tool-field">${esc(l.label)}<textarea data-detail="${l.id}" rows="2" maxlength="2000" ${l.locked ? "disabled" : ""}>${esc(l.text)}</textarea></label>`,
          )
          .join(
            "",
          )}${button("event", "Add another event")}${group("Languages & guest copies", button("bilingual", "Copy layout to another language"))}${group("Wording ideas", '<p class="muted">Starting points in English. Review and adapt them for your family.</p>' + ["Together with our families, we invite you to celebrate", "Your presence will make our celebration complete", "With love and blessings from our families"].map((t) => button("wording", esc(t), `data-wording="${esc(t)}"`)).join(""))}`;
    }
    function pageData(d) {
      const page = copy(d);
      delete page.pages;
      return page;
    }
    function pageList() {
      const d = api.getDoc();
      d.pageId ||= "page-main";
      d.pageOrder ??= 0;
      return [pageData(d), ...(d.pages || [])].sort(
        (a, b) => (a.pageOrder || 0) - (b.pageOrder || 0),
      );
    }
    function renderPages() {
      const d = api.getDoc(),
        pages = pageList();
      $("#pages-panel").innerHTML =
        `<div class="panel-intro"><h2>Pages &amp; size</h2><p>Create a matching set, one page at a time.</p></div>${input("page-name", "Page name", d.pageName || "Invitation")}${button("rename-page", "Rename page")}<div class="page-actions">${button("new-page", "Add blank page")}${button("copy-page", "Duplicate page")}${button("page-earlier", "Move page earlier")}${button("page-later", "Move page later")}${button("delete-page", "Delete this page", pages.length === 1 ? "disabled" : "")}</div>${group(
          "Resize this page",
          select(
            "size-preset",
            "Preset",
            [
              ["600,900", "Portrait invitation"],
              ["900,600", "Landscape invitation"],
              ["800,800", "Square"],
              ["600,400", "RSVP card"],
              ["400,600", "Thank-you card"],
            ],
            "600,900",
          ) +
            select(
              "size-unit",
              "Units",
              [
                ["px", "Pixels"],
                ["mm", "Millimetres (300 dpi)"],
                ["in", "Inches (300 dpi)"],
              ],
              "px",
            ) +
            input("page-width", "Width", d.width, "number", 'min="1"') +
            input("page-height", "Height", d.height, "number", 'min="1"') +
            button("resize-page", "Preview size"),
        )}<p class="muted">Paper is ${d.width} × ${d.height} px. Pages are saved together in this language’s draft.</p>`;
      $("#page-strip").innerHTML =
        pages
          .map(
            (p, i) =>
              `<div class="page-tab${p.pageId === d.pageId ? " is-current" : ""}">${button("page", `<span class="page-mini" aria-hidden="true">${core.markup(p)}</span><span>${esc(p.pageName || "Page " + (i + 1))}${p.pageId === d.pageId ? " · Editing" : ""}</span>`, `data-index="${p.pageId === d.pageId ? 0 : d.pages.findIndex((other) => other.pageId === p.pageId) + 1}" aria-pressed="${p.pageId === d.pageId}"`)}${button("delete-page", '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>', `class="page-close" data-page-id="${esc(p.pageId)}" aria-label="Delete page ${i + 1}: ${esc(p.pageName || "Invitation")}" title="${pages.length === 1 ? "Keep at least one page" : "Delete page"}"${pages.length === 1 ? " disabled" : ""}`)}</div>`,
          )
          .join("") + button("new-page", "+", 'aria-label="Add a blank page"');
    }
    function switchPage(index) {
      if (!index) return;
      mutate(() => {
        const d = api.getDoc(),
          next = d.pages[index - 1],
          previous = pageData(d),
          others = d.pages.filter((_, i) => i !== index - 1);
        Object.assign(d, next, {
          pages: [previous, ...others],
        });
      }, "Page opened.");
      api.select(null);
      api.fit();
    }
    async function renderProjects() {
      const target = $("#projects-panel");
      target.innerHTML =
        '<div class="panel-intro"><h2>Your projects</h2><p>Saved on this device. Add your finished invitation to the cart.</p></div>' +
        input(
          "project-name",
          "Project name",
          api.getDoc()?.name || "Invitation",
        ) +
        '<div class="project-actions">' +
        button("save-copy", "Save a named copy") +
        button("import", "Open backup file") +
        '</div><h3>Saved copies &amp; recovery</h3><div id="project-list" role="status">Loading saved projects…</div>' +
        button("reset", "Restore original design") +
        button("storage", "Manage original uploads") +
        '<p class="muted" id="storage-size"></p>';
      try {
        const projects = (await db("getAll")).sort((a, b) => b.time - a.time);
        $("#project-list").innerHTML = projects.length
          ? projects
              .map(
                (p) =>
                  `<div class="saved-project"><div><strong>${esc(p.name)}</strong><small>${new Date(p.time).toLocaleString()} · ${esc(p.doc.language)}</small></div>${button("open-project", "Open", `data-id="${esc(p.id)}"`)}${button("delete-project", "Remove", `data-id="${esc(p.id)}"`)}</div>`,
              )
              .join("")
          : '<p class="muted">No copies yet. Save one before trying a new direction.</p>';
        if (navigator.storage?.estimate) {
          const usage = await navigator.storage.estimate();
          $("#storage-size").textContent =
            `This site uses approximately ${(usage.usage / 1048576).toFixed(1)} MB of device storage.`;
        }
      } catch {
        $("#project-list").textContent =
          "Device project storage is unavailable. Keep the studio open and try again.";
        if (!scope.disposed) notify($("#project-list").textContent);
      }
    }
    async function snapshot(name, auto = false) {
      const d = copy(api.getDoc());
      await db("put", {
        id: auto ? `recovery-${d.design}-${d.language}` : api.uid(),
        name: name || d.name || "Invitation",
        time: Date.now(),
        doc: d,
      });
    }
    const textStudio = services.VizhaTextStudio(api);
    function render() {
      if (!api.getDoc()) return;
      textStudio.render();
      renderPages();
      if (
        tabName === "colours" &&
        !$("#colours-panel").contains(document.activeElement)
      )
        renderColours();
      if (
        tabName === "details" &&
        !$("#details-panel").contains(document.activeElement)
      )
        renderDetails();
      $("#canvas-hint").textContent =
        api.selectedLayers().length > 1
          ? `${api.selectedLayers().length} elements selected`
          : "Shift-click to select several elements";
    }
    function properties(panel) {
      if (assetTarget && api.current()?.id !== assetTarget) {
        assetTarget = null;
        $("#asset-replace-note")?.remove();
      }
      const list = api.selectedLayers(),
        l = api.current();
      $("#selection-status").textContent =
        list.length > 1
          ? `${list.length} elements selected`
          : l
            ? `${l.label} selected`
            : "";
      if (list.length > 1) {
        $("#selection-kind").textContent = "Selection";
        panel.innerHTML = `<div class="selection-title">${list.length} elements</div><p class="muted">Arrange them together. Locked elements stay in place.</p>${arrangeTools()}<div class="property-actions">${button("group", "Group")}${button("ungroup", "Ungroup")}${button("copy", "Copy")}${button("duplicate-selected", "Duplicate")}${button("delete-selected", "Delete")}</div>${group("Transform selection", input("group-scale", "Scale %", 100, "number", "min=10 max=400") + input("group-rotation", "Rotate °", 0, "number", "min=-180 max=180") + button("transform-group", "Apply transform"))}`;
        return;
      }
      if (!l) {
        panel.innerHTML = `<div class="empty-selection"><h2>Make it yours</h2><p>Select any text, photo or decoration to edit it. Start with Details to update your invitation wording.</p></div><div class="quick-start">${button("details-tab", "Edit invitation details")}${button("colours-tab", "Explore colours")}${button("select-all", "Select all elements")}</div>${group("Canvas tools", button("fit-selection", "Fit selection") + button("toggle-snap", `Snapping: ${snap ? "on" : "off"}`) + button("paste", "Paste copied elements"))}<p class="muted">Tip: Shift-click selects several elements. Arrow keys move your selection. Undo is always available above.</p>`;
        return;
      }
      if (l.locked) return;
      panel.insertAdjacentHTML(
        "afterbegin",
        `<label class="layer-name-label"><span>Layer name</span><input data-prop="label" value="${esc(l.label)}" maxlength="80"></label>`,
      );
      if (l.type === "text") {
        const family = panel.querySelector("[data-prop=font]");
        for (const font of api.getDoc().fonts || []) {
          if (![...family.options].some((o) => o.value === font.name))
            family.add(new Option(font.name, font.name));
        }
        const extra = group(
          "More text options",
          `<label class="tool-field">Find a font<input id="font-search" type="search" placeholder="Search available fonts"></label><div class="font-sample" style="font-family:${esc(l.font)}">${esc(l.text.slice(0, 80) || "Your invitation")}</div><p class="muted">Regional Noto fonts support the selected invitation language. Decorative Latin fonts may fall back for regional scripts.</p><div class="property-row">${prop("weight", "Weight", l.weight, "number", 'min="100" max="900" step="100"')}${prop("padding", "Text padding", l.padding || 0, "number", 'min="0" max="100"')}</div><label class="tool-field">Vertical alignment<select data-prop="vertical">${["top", "center", "bottom"].map((v) => `<option ${v === (l.vertical || "top") ? "selected" : ""}>${v}</option>`).join("")}</select></label><div class="property-actions">${button("fit-text", "Fit text to box")}${button("expand-text", "Expand text box")}${button("inline-text", "Edit on canvas")}</div><div class="property-actions">${button("copy-style", "Copy formatting")}${button("reset-type", "Reset typography")}${button("paste-style", "Paste formatting")}${button("rich-text", "Format selected words")}${button("font-upload", "Upload your font")}</div><label class="ratio-control"><input type="checkbox" data-prop="shadow" ${l.shadow ? "checked" : ""}> Soft text shadow</label><div class="property-row">${prop("outline", "Outline width", l.outline || 0, "number", 'min="0" max="5" step="0.5"')}${prop("outlineColor", "Outline colour", l.outlineColor || "#ffffff", "color")}</div>`,
        );
        panel.insertAdjacentHTML("beforeend", extra);
        const node = $(
          `#canvas-wrap [data-layer="${l.id}"] .studio-text-content`,
        );
        if (node && node.scrollHeight > l.h - (l.padding || 0) * 2 + 3)
          panel.insertAdjacentHTML(
            "afterbegin",
            '<p class="tool-warning" role="status">This text extends beyond its box. Expand the box or use Fit text.</p>',
          );
      }
      if (l.photo)
        panel.insertAdjacentHTML(
          "beforeend",
          group(
            "Crop & photo adjustments",
            `<p class="muted">Move the photo inside its frame without changing the original.</p>${prop("cropZoom", "Zoom inside frame", l.cropZoom || 1, "range", 'min="1" max="5" step="0.05"')}${prop("cropX", "Horizontal crop %", l.cropX ?? 50, "range", 'min="0" max="100"')}${prop("cropY", "Vertical crop %", l.cropY ?? 50, "range", 'min="0" max="100"')}<div class="property-actions">${button("reset-crop", "Reset crop")}${button("photo-background", "Use as background")}</div>${["brightness", "contrast", "saturation", "warmth", "hue"].map((k) => prop(k, k[0].toUpperCase() + k.slice(1), l[k] ?? (["warmth", "hue"].includes(k) ? 0 : 100), "range", `min="${k === "hue" ? -180 : 0}" max="${k === "hue" ? 180 : k === "warmth" ? 100 : 200}"`)).join("")}${button("reset-photo", "Reset adjustments")}<p class="muted">${l.sourceWidth ? `Image: ${l.sourceWidth} × ${l.sourceHeight} px. At 2× export, ${l.sourceWidth < l.w * 2 || l.sourceHeight < l.h * 2 ? "this photo may look soft." : "resolution is sufficient at its current size."}` : "Check photo sharpness in the invitation preview."}</p>`,
            true,
          ),
        );
      if (l.type === "image" && !l.qr)
        panel.insertAdjacentHTML(
          "beforeend",
          group(
            "Artwork colour",
            svgText(l)
              ? button("colours-tab", "Edit artwork colours")
              : '<p class="muted">This image is one layer. Select a colour region to recolour or erase its background.</p>' +
                  button("raster", "Selective recolour / erase"),
          ) +
            button("restore-art", "Restore original artwork") +
            button("replace-decoration", "Replace with a decoration"),
        );
      if (l.qr)
        panel.insertAdjacentHTML(
          "beforeend",
          `<p class="muted qr-destination"><strong>Scan destination</strong><br>${esc(services.VizhaQR.payload(l.qr))}</p>${button("qr-caption", "Add a scan caption")}${button("preview-invitation", "Preview the finished QR")}`,
        );
      panel.insertAdjacentHTML(
        "beforeend",
        group(
          "Arrange & transform",
          arrangeTools() +
            `<div class="property-actions">${button("flip-x", "Flip horizontal")}${button("flip-y", "Flip vertical")}${button("top", "Bring to front")}${button("bottom", "Send to back")}</div><label class="ratio-control"><input data-prop="positionLocked" type="checkbox"${l.positionLocked ? " checked" : ""}> Lock position only</label><label class="ratio-control"><input data-prop="aspectLocked" type="checkbox"${l.aspectLocked ? " checked" : ""}> Keep proportions</label>${select(
              "blend-mode",
              "Blend mode",
              [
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
              ].map((v) => [
                v,
                v.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase()),
              ]),
              l.blend || "normal",
            )}`,
        ) + button("reset-layer", "Reset this layer"),
      );
      textStudio.properties(panel);
      if (l.positionLocked)
        [...panel.querySelectorAll("[data-prop]")]
          .filter((n) =>
            ["x", "y", "w", "h", "rotation"].includes(n.dataset.prop),
          )
          .forEach((n) => (n.disabled = true));
    }
    function arrangeTools() {
      return `<label class="tool-field">Align relative to<select id="align-reference"><option value="page">Page</option><option value="selection">Selection bounds</option></select></label><div class="align-grid">${[
        ["left", "Left"],
        ["center", "Centre"],
        ["right", "Right"],
        ["top", "Top"],
        ["middle", "Middle"],
        ["bottom", "Bottom"],
      ]
        .map(([a, t]) => button("align", t, `data-align="${a}"`))
        .join(
          "",
        )}</div><div class="property-actions">${button("distribute-x", "Space horizontally")}${button("distribute-y", "Space vertically")}</div>`;
    }
    function arrange(kind) {
      const items = api
        .selectedLayers()
        .filter((l) => !l.locked && !l.positionLocked);
      if (!items.length) return;
      const d = api.getDoc();
      let bounds = {
        x: 0,
        y: 0,
        w: d.width,
        h: d.height,
      };
      if ($("#align-reference")?.value === "selection") {
        const x = Math.min(...items.map((l) => l.x)),
          y = Math.min(...items.map((l) => l.y));
        bounds = {
          x,
          y,
          w: Math.max(...items.map((l) => l.x + l.w)) - x,
          h: Math.max(...items.map((l) => l.y + l.h)) - y,
        };
      }
      mutate(() => {
        for (const l of items) {
          if (kind === "left") l.x = bounds.x;
          if (kind === "center") l.x = bounds.x + (bounds.w - l.w) / 2;
          if (kind === "right") l.x = bounds.x + bounds.w - l.w;
          if (kind === "top") l.y = bounds.y;
          if (kind === "middle") l.y = bounds.y + (bounds.h - l.h) / 2;
          if (kind === "bottom") l.y = bounds.y + bounds.h - l.h;
        }
      }, "Selection aligned.");
    }
    function distribute(axis) {
      const items = api
        .selectedLayers()
        .filter((l) => !l.locked && !l.positionLocked)
        .sort((a, b) => a[axis] - b[axis]);
      if (items.length < 3)
        throw Error(
          "Select at least three unlocked elements to space them evenly.",
        );
      const dim = axis === "x" ? "w" : "h";
      mutate(() => {
        const start = items[0][axis],
          last = items.at(-1),
          end = last[axis] + last[dim],
          gap =
            (end - start - items.reduce((n, l) => n + l[dim], 0)) /
            (items.length - 1);
        let pos = start;
        for (const l of items) {
          l[axis] = pos;
          pos += l[dim] + gap;
        }
      }, "Elements spaced evenly.");
    }
    function duplicateSelection(offset = 18) {
      const items = copy(api.selectedLayers());
      if (api.getDoc().layers.length + items.length > 150)
        throw Error("This page supports up to 150 layers.");
      const groups = new Map();
      mutate(() => {
        for (const l of items) {
          l.id = api.uid();
          l.x += offset;
          l.y += offset;
          if (l.group) {
            if (!groups.has(l.group)) groups.set(l.group, api.uid());
            l.group = groups.get(l.group);
          }
          api.getDoc().layers.push(l);
        }
      });
      api.setSelection(items.map((l) => l.id));
    }
    function fitText(expand = false) {
      const l = api.current();
      if (!l || l.type !== "text") return;
      mutate(
        () => {
          const height = () => {
            api.renderCanvas();
            return (
              ($(`#canvas-wrap [data-layer="${l.id}"] .studio-text-content`)
                ?.scrollHeight || 0) +
              (l.padding || 0) * 2
            );
          };
          if (expand) {
            l.h = height() + 2;
            return;
          }
          let low = 6,
            high = Math.floor(l.size),
            best = 6;
          while (low <= high) {
            const size = Math.floor((low + high) / 2);
            l.size = size;
            if (height() <= l.h + 1) {
              best = size;
              low = size + 1;
            } else high = size - 1;
          }
          l.size = best;
        },
        expand
          ? "Text box expanded."
          : "Text fitted without changing your wording.",
      );
    }
    function selectAll() {
      api.setSelection(
        api
          .getDoc()
          .layers.filter((l) => !l.hidden)
          .map((l) => l.id),
      );
    }
    function addShape(kind) {
      const shape = {
        rectangle: '<rect x="5" y="5" width="190" height="130" rx="8"/>',
        ellipse: '<ellipse cx="100" cy="70" rx="94" ry="64"/>',
        line: '<path d="M5 70h190" fill="none"/>',
        frame:
          '<rect x="5" y="5" width="190" height="130" rx="64" fill="none"/>',
      }[kind];
      api.addLayer({
        type: "image",
        label: kind[0].toUpperCase() + kind.slice(1),
        src: toSVG(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140" fill="#e6d5bd" stroke="#681f35" stroke-width="3">${shape}</svg>`,
        ),
        x: 200,
        y: 300,
        w: 200,
        h: 140,
      });
    }
    $("#add-panel").insertAdjacentHTML(
      "beforeend",
      '<h3>Shapes &amp; frames</h3><div class="shape-grid">' +
        ["rectangle", "ellipse", "line", "frame"]
          .map((k) =>
            button(
              "shape",
              k[0].toUpperCase() + k.slice(1),
              `data-shape="${k}"`,
            ),
          )
          .join("") +
        "</div><h3>Your artwork</h3>" +
        button("import-svg", "Import SVG artwork") +
        '<p class="muted">SVG shapes are sanitised and imported as one recolourable layer. PNG/JPG photos belong in Photos.</p>',
    );
    scope.listen($("body"), "click", async (e) => {
      const b = e.target.closest("[data-tool]");
      if (!b || b.disabled || !api.getDoc()) return;
      b.focus({
        preventScroll: true,
      });
      const action = b.dataset.tool,
        l = api.current(),
        d = api.getDoc();
      try {
        if (action === "help")
          dialog(
            "A little help, right here",
            `<p>Start in <strong>Details</strong> to change names and event information. Select an element on the invitation for its appearance and position controls.</p><dl class="shortcut-list"><dt>Shift + click</dt><dd>Select several elements</dd><dt>⌘ / Ctrl + A</dt><dd>Select all elements</dd><dt>⌘ / Ctrl + C / V</dt><dd>Copy / paste elements</dd><dt>⌘ / Ctrl + D</dt><dd>Duplicate selection</dd><dt>⌘ / Ctrl + G</dt><dd>Group selection</dd><dt>Arrow keys</dt><dd>Move 1 px; hold Shift for 10 px</dd><dt>⌘ / Ctrl + Z</dt><dd>Undo; add Shift to redo</dd></dl><p>Use numeric fields and alignment buttons instead of dragging. Add your finished invitation to the cart. Drafts and cart items stay in this browser.</p>`,
          );
        if (action.endsWith("-tab")) {
          api.switchTab(action.replace("-tab", ""));
          mobile("tools");
        }
        if (action === "paper-target") {
          api.select(null);
          renderColours();
        }
        if (action === "source-colour") {
          colourSource = b.dataset.colour;
          renderColours();
        }
        if (action === "swatch") applyColour(b.dataset.colour);
        if (action === "apply-colour") applyColour($("#colour-hex").value);
        if (action === "apply-rgb") {
          const values = $("#colour-rgb").value.split(",").map(Number);
          if (
            values.length !== 3 ||
            values.some((v) => !Number.isFinite(v) || v < 0 || v > 255)
          )
            throw Error(
              "Use three numbers from 0 to 255, separated by commas.",
            );
          applyColour(
            "#" +
              values
                .map((v) => Math.round(v).toString(16).padStart(2, "0"))
                .join(""),
          );
        }
        if (action === "apply-hsl") {
          const v = $("#colour-hsl").value.split(",").map(Number);
          if (
            v.length !== 3 ||
            v.some((n) => !Number.isFinite(n)) ||
            v[0] < 0 ||
            v[0] > 360 ||
            v[1] < 0 ||
            v[1] > 100 ||
            v[2] < 0 ||
            v[2] > 100
          )
            throw Error("Use hue 0–360, saturation 0–100 and lightness 0–100.");
          const h = (v[0] % 360) / 60,
            s = v[1] / 100,
            light = v[2] / 100,
            c = (1 - Math.abs(2 * light - 1)) * s,
            x = c * (1 - Math.abs((h % 2) - 1)),
            m = light - c / 2,
            rgb = [
              [c, x, 0],
              [x, c, 0],
              [0, c, x],
              [0, x, c],
              [x, 0, c],
              [c, 0, x],
            ][Math.floor(h)];
          applyColour(
            "#" +
              rgb
                .map((n) =>
                  Math.round((n + m) * 255)
                    .toString(16)
                    .padStart(2, "0"),
                )
                .join(""),
          );
        }
        if (action === "eyedropper") {
          if (!window.EyeDropper)
            throw Error(
              "Screen colour picking is unavailable in this browser. Use a design swatch or enter a HEX colour.",
            );
          try {
            applyColour((await new EyeDropper().open()).sRGBHex);
          } catch (err) {
            if (err.name !== "AbortError") throw err;
          }
        }
        if (action === "art-shape-style" && l && colourable(l) && svgText(l)) {
          const xml = new DOMParser().parseFromString(
              svgText(l),
              "image/svg+xml",
            ),
            stroke = num($("#art-stroke").value, 0, 30),
            radius = num($("#art-corner").value, 0, 100);
          mutate(() => {
            l.originalSrc ||= l.src;
            xml.documentElement.setAttribute("stroke-width", stroke);
            const dash =
              $("#art-stroke-style").value === "dashed"
                ? "8 5"
                : $("#art-stroke-style").value === "dotted"
                  ? "1 5"
                  : "none";
            xml.documentElement.setAttribute("stroke-dasharray", dash);
            xml
              .querySelectorAll("[stroke-dasharray]")
              .forEach((n) => n.setAttribute("stroke-dasharray", dash));
            xml
              .querySelectorAll("[stroke-width]")
              .forEach((n) => n.setAttribute("stroke-width", stroke));
            xml
              .querySelectorAll("rect")
              .forEach((n) => n.setAttribute("rx", radius));
            l.src = toSVG(new XMLSerializer().serializeToString(xml));
          });
        }
        if (action === "gradient")
          mutate(
            () =>
              (d.gradient = {
                type: $("#gradient-type").value,
                angle: Number($("#gradient-angle").value),
                colors: [$("#gradient-start").value, $("#gradient-end").value],
              }),
          );
        if (action === "solid") mutate(() => (d.gradient = null));
        if (action === "save-palette") {
          if (palettes.length >= 16)
            throw Error(
              "You can keep up to 12 custom palettes in this browser.",
            );
          dialog(
            "Save your palette",
            input("palette-name", "Palette name", "My celebration") +
              input("palette-ink", "Text colour", "#681f35", "color") +
              input("palette-accent", "Artwork colour", "#b58d48", "color") +
              input("palette-paper", "Paper colour", d.background, "color") +
              button("store-palette", "Save palette", 'class="primary"'),
          );
          $('[data-tool="store-palette"]').onclick = () => {
            const name =
                $("#palette-name").value.trim().slice(0, 40) || "My palette",
              cs = [
                $("#palette-ink").value,
                $("#palette-accent").value,
                $("#palette-paper").value,
              ];
            palettes.push([name, cs]);
            try {
              localStorage.setItem(
                "vizha-studio-palettes-v1",
                JSON.stringify(palettes.slice(4)),
              );
            } catch {
              api.message(
                "Palette is available for this session, but browser storage is full.",
              );
            }
            closeDialog();
            renderColours();
          };
        }
        if (action === "palette")
          previewChange(
            palettes[b.dataset.index][0],
            paletteDocument(Number(b.dataset.index)),
          );
        if (action === "replace-colour") {
          const next = copy(d);
          replaceColour(
            next,
            $("#replace-from").value,
            $("#replace-to").value,
            $("#replace-scope").value === "selection"
              ? api.selectedLayers().map((l) => l.id)
              : null,
          );
          previewChange("Review colour replacement", next);
        }
        if (action === "confirm-change") {
          api.record();
          api.replaceDoc($("#studio-dialog").proposed);
          closeDialog();
        }
        if (action === "align") arrange(b.dataset.align);
        if (action === "distribute-x" || action === "distribute-y")
          distribute(action.at(-1));
        if (action === "transform-group") {
          const items = api
              .selectedLayers()
              .filter((l) => !l.locked && !l.positionLocked),
            scale = num($("#group-scale").value, 10, 400) / 100,
            angle = num($("#group-rotation").value, -180, 180),
            rad = (angle * Math.PI) / 180;
          if (items.length) {
            const left = Math.min(...items.map((l) => l.x)),
              top = Math.min(...items.map((l) => l.y)),
              right = Math.max(...items.map((l) => l.x + l.w)),
              bottom = Math.max(...items.map((l) => l.y + l.h)),
              cx = (left + right) / 2,
              cy = (top + bottom) / 2;
            mutate(
              () =>
                items.forEach((l) => {
                  const dx = (l.x + l.w / 2 - cx) * scale,
                    dy = (l.y + l.h / 2 - cy) * scale;
                  l.w *= scale;
                  l.h *= scale;
                  l.size *= scale;
                  l.x = cx + dx * Math.cos(rad) - dy * Math.sin(rad) - l.w / 2;
                  l.y = cy + dx * Math.sin(rad) + dy * Math.cos(rad) - l.h / 2;
                  l.rotation += angle;
                }),
              "Selection transformed.",
            );
          }
        }
        if (action === "select-all") selectAll();
        if (action === "group") {
          if (api.selectedLayers().length < 2)
            throw Error("Select two or more elements to group.");
          mutate(() => {
            const id = api.uid();
            api
              .selectedLayers()
              .filter((l) => !l.locked)
              .forEach((l) => (l.group = id));
          }, "Elements grouped.");
        }
        if (action === "ungroup")
          mutate(() =>
            api
              .selectedLayers()
              .filter((l) => !l.locked)
              .forEach((l) => (l.group = "")),
          );
        if (action === "copy") {
          clipboard = copy(api.selectedLayers());
          api.message(
            `${clipboard.length} elements copied. Open another page and paste to reuse them.`,
          );
        }
        if (action === "paste") {
          if (!clipboard.length) throw Error("Copy an element first.");
          if (d.layers.length + clipboard.length > 150)
            throw Error("This page supports up to 150 elements.");
          const items = copy(clipboard),
            groups = new Map();
          mutate(() => {
            items.forEach((l) => {
              l.id = api.uid();
              l.x += 18;
              l.y += 18;
              if (l.group) {
                if (!groups.has(l.group)) groups.set(l.group, api.uid());
                l.group = groups.get(l.group);
              }
              d.layers.push(l);
            });
          });
          api.setSelection(items.map((l) => l.id));
        }
        if (action === "duplicate-selected") duplicateSelection();
        if (action === "delete-selected")
          mutate(() => {
            d.layers = d.layers.filter(
              (l) => !api.selectedLayers().includes(l) || l.locked,
            );
            api.setSelection([]);
          });
        if (
          ["flip-x", "flip-y"].includes(action) &&
          l &&
          !l.qr &&
          !l.locked &&
          !l.positionLocked
        )
          mutate(
            () =>
              (l[action === "flip-x" ? "flipX" : "flipY"] =
                !l[action === "flip-x" ? "flipX" : "flipY"]),
          );
        if (["top", "bottom"].includes(action) && l && !l.locked)
          mutate(() => {
            d.layers = d.layers.filter((x) => x !== l);
            d.layers[action === "top" ? "push" : "unshift"](l);
          });
        if (action === "copy-style" && l) {
          copiedStyle = Object.fromEntries(
            [
              "font",
              "size",
              "weight",
              "italic",
              "underline",
              "strike",
              "textCase",
              "textPath",
              "curve",
              "color",
              "align",
              "leading",
              "tracking",
              "padding",
              "vertical",
              "outline",
              "outlineColor",
              "shadow",
            ].map((k) => [k, l[k]]),
          );
          api.message("Text formatting copied.");
        }
        if (action === "paste-style" && l?.type === "text") {
          if (!copiedStyle)
            throw Error("Copy formatting from a text layer first.");
          mutate(() => Object.assign(l, copiedStyle));
        }
        if (action === "reset-type" && l?.type === "text") {
          const source =
            original?.layers.find(
              (x) => l.sourceKey && x.sourceKey === l.sourceKey,
            ) || original?.layers.find((x) => x.label === l.label);
          if (!source)
            throw Error(
              "This added text has no template typography to restore.",
            );
          mutate(() => {
            for (const key of [
              "font",
              "size",
              "weight",
              "italic",
              "underline",
              "strike",
              "textCase",
              "textPath",
              "curve",
              "color",
              "align",
              "leading",
              "tracking",
            ])
              l[key] = source[key];
            l.runs = null;
          });
        }
        if (action === "fit-text" || action === "expand-text")
          fitText(action === "expand-text");
        if (action === "inline-text" && l?.type === "text") {
          const el = $(
            `#canvas-wrap [data-layer="${l.id}"] .studio-text-content`,
          );
          if (!el) throw Error("Use the wording field to edit text on a path.");
          if (el.isContentEditable) return;
          el.contentEditable = "true";
          el.setAttribute("role", "textbox");
          el.setAttribute("aria-label", "Edit " + l.label);
          el.focus();
          scope.listen(
            el,
            "blur",
            () => {
              const text = el.innerText.slice(0, 2000);
              el.removeAttribute("contenteditable");
              el.removeAttribute("role");
              el.removeAttribute("aria-label");
              if (api.getDoc() !== d || !d.layers.includes(l)) return;
              mutate(() => {
                l.text = text;
                l.runs = null;
              });
            },
            {
              once: true,
            },
          );
        }
        if (action === "rich-text") richText(l);
        if (action === "original-photo" && l?.originalAsset) {
          const asset = await db("get", l.originalAsset, "assets");
          if (!asset?.file)
            throw Error(
              "The original file is no longer in this browser. Your canvas copy is still available.",
            );
          download(asset.file, asset.name);
        }
        if (action === "font-upload") fontUpload();
        if (action === "reset-crop" && l)
          mutate(() =>
            Object.assign(l, {
              cropX: 50,
              cropY: 50,
              cropZoom: 1,
            }),
          );
        if (action === "reset-photo" && l)
          mutate(() =>
            Object.assign(l, {
              brightness: 100,
              contrast: 100,
              saturation: 100,
              warmth: 0,
              hue: 0,
            }),
          );
        if (action === "photo-background" && l && !l.locked)
          mutate(() => {
            Object.assign(l, {
              x: 0,
              y: 0,
              w: d.width,
              h: d.height,
              photoFrame: "original",
              photoFit: "cover",
            });
            d.layers = d.layers.filter((x) => x !== l);
            d.layers.unshift(l);
          });
        if (action === "replace-decoration" && l && !l.qr && !l.locked) {
          assetTarget = l.id;
          api.switchTab("add");
          $("#asset-replace-note")?.remove();
          $("#add-panel").insertAdjacentHTML(
            "afterbegin",
            `<div id="asset-replace-note" class="tool-warning">Choose a decoration to replace ${esc(l.label)}. Position and size stay the same. ${button("cancel-art-replace", "Cancel replacement")}</div>`,
          );
        }
        if (action === "cancel-art-replace") {
          assetTarget = null;
          $("#asset-replace-note")?.remove();
        }
        if (action === "restore-art" && l) {
          if (!l.originalSrc)
            throw Error("This artwork is already using its original image.");
          mutate(() => (l.src = l.originalSrc));
        }
        if (action === "reset-layer" && l) {
          const seedLayer =
            original?.layers.find(
              (x) => l.sourceKey && x.sourceKey === l.sourceKey,
            ) ||
            original?.layers.find((x) => x.id === l.id) ||
            original?.layers.find((x) => x.label === l.label);
          if (!seedLayer)
            throw Error(
              "This is an added layer. Use Undo or delete it to start again.",
            );
          mutate(() =>
            Object.assign(l, copy(seedLayer), {
              id: l.id,
            }),
          );
        }
        if (action === "qr-caption" && l?.qr)
          api.addLayer({
            text:
              l.qr.kind === "venue" ? "Scan for directions" : "Scan to open",
            label: "QR caption",
            x: l.x,
            y: l.y + l.h + 8,
            w: l.w,
            h: 35,
            size: 16,
          });
        if (action === "shape") addShape(b.dataset.shape);
        if (action === "event")
          api.addLayer({
            text: "Reception\nDate · Time\nVenue / address",
            label: "Additional event",
            x: 100,
            y: d.height * 0.65,
            w: d.width - 200,
            h: 120,
            size: 24,
          });
        if (action === "wording")
          api.addLayer({
            text: b.dataset.wording,
            label: "Family message",
            x: 60,
            y: d.height * 0.72,
            w: d.width - 120,
            h: 90,
            size: 20,
          });
        if (action === "rename-page")
          mutate(() => (d.pageName = $("#page-name").value.slice(0, 60)));
        if (action === "page") switchPage(Number(b.dataset.index));
        if (action === "new-page" || action === "copy-page") {
          if ((d.pages || []).length >= 11)
            throw Error("A project supports up to 12 pages.");
          const next = pageData(d);
          next.pageId = api.uid();
          next.pageOrder =
            Math.max(...pageList().map((p) => p.pageOrder || 0)) + 1;
          if (action === "new-page") {
            next.layers = [];
            next.pageName = "New page";
          } else next.pageName = (next.pageName || "Invitation") + " copy";
          mutate(() => {
            d.pages ||= [];
            d.pages.push(next);
          });
          switchPage(d.pages.length);
        }
        if (action === "page-earlier" || action === "page-later") {
          const pages = pageList(),
            index = pages.findIndex((p) => p.pageId === d.pageId),
            other = pages[index + (action === "page-earlier" ? -1 : 1)];
          if (other)
            mutate(() => {
              const target = d.pages.find((p) => p.pageId === other.pageId),
                previous = d.pageOrder;
              d.pageOrder = target.pageOrder;
              target.pageOrder = previous;
            });
        }
        if (action === "delete-page") {
          const id = b.dataset.pageId || d.pageId,
            pages = pageList(),
            index = pages.findIndex((p) => p.pageId === id),
            fromStrip = !!b.closest("#page-strip");
          if (pages.length === 1 || index < 0) return;
          const active = id === d.pageId;
          mutate(() => {
            if (active) {
              const next = pages[index + 1] || pages[index - 1];
              Object.assign(d, next, {
                pages: pages.filter(
                  (p) => p.pageId !== id && p.pageId !== next.pageId,
                ),
              });
            } else d.pages = d.pages.filter((p) => p.pageId !== id);
          }, "Page removed. Use Undo to restore it.");
          if (active) {
            api.select(null);
            api.fit();
          }
          if (fromStrip)
            $('#page-strip [data-tool="page"][aria-pressed="true"]')?.focus({
              preventScroll: true,
            });
        }
        if (action === "resize-page") {
          const unit = $("#size-unit").value,
            factor = unit === "mm" ? 300 / 25.4 : unit === "in" ? 300 : 1,
            w = Math.round(Number($("#page-width").value) * factor),
            h = Math.round(Number($("#page-height").value) * factor);
          if (w < 200 || w > 2400 || h < 200 || h > 3200)
            throw Error(
              "Choose a size between 200–2400 px wide and 200–3200 px high.",
            );
          const next = copy(d),
            sx = w / d.width,
            sy = h / d.height;
          next.width = w;
          next.height = h;
          for (const layer of next.layers) {
            layer.x *= sx;
            layer.y *= sy;
            layer.w *= sx;
            layer.h *= sy;
            layer.size *= Math.min(sx, sy);
            if (layer.qr) layer.h = layer.w;
          }
          previewChange("Review resized invitation", next);
        }
        if (action === "save-copy") {
          d.name = $("#project-name").value.trim() || "Invitation";
          await snapshot(d.name);
          api.changed();
          await renderProjects();
          api.message("Project copy saved on this device.");
        }
        if (action === "backup")
          download(
            new Blob(
              [
                JSON.stringify(
                  {
                    format: "vizha-studio-project",
                    version: 1,
                    document: d,
                  },
                  null,
                  2,
                ),
              ],
              {
                type: "application/json",
              },
            ),
            (d.name || "invitation") + ".vizha.json",
          );
        if (action === "import") $("#project-import").click();
        if (action === "open-project") {
          const project = (await db("getAll")).find(
            (p) => p.id === b.dataset.id,
          );
          if (!project) throw Error("This project is no longer available.");
          if (
            project.doc.design !== d.design ||
            project.doc.language !== d.language
          ) {
            if (!api.persist())
              throw Error(
                "Save your current draft before opening another design.",
              );
            scope.navigate(
              `/studio/?design=${project.doc.design}&language=${project.doc.language}&project=${encodeURIComponent(project.id)}`,
            );
            return;
          }
          previewChange("Restore saved project", core.validate(project.doc));
        }
        if (action === "delete-project") {
          await db("delete", b.dataset.id);
          await renderProjects();
        }
        if (action === "reset") {
          const next = await api.seed();
          previewChange("Restore original design", next);
        }
        if (action === "select-mode" || action === "pan-mode") {
          hand = action === "pan-mode";
          $$('.canvas-tools [data-tool$="-mode"]').forEach((n) =>
            n.setAttribute(
              "aria-pressed",
              String(n.dataset.tool === (hand ? "pan-mode" : "select-mode")),
            ),
          );
          $("#stage").classList.toggle("is-panning", hand);
        }
        if (action === "guides") {
          guide = !guide;
          $("#stage").classList.toggle("show-guides", guide);
          b.setAttribute("aria-pressed", String(guide));
        }
        if (action === "toggle-snap") {
          snap = !snap;
          properties();
        }
        if (action === "zoom-100") api.setZoom(1);
        if (action === "fit-selection") {
          const list = api.selectedLayers();
          if (!list.length) {
            api.fit();
            return;
          }
          const w =
              Math.max(...list.map((l) => l.x + l.w)) -
              Math.min(...list.map((l) => l.x)),
            h =
              Math.max(...list.map((l) => l.y + l.h)) -
              Math.min(...list.map((l) => l.y));
          api.setZoom(
            Math.min(
              ($("#stage").clientWidth - 64) / w,
              ($("#stage").clientHeight - 64) / h,
            ),
          );
          $(`#canvas-wrap [data-layer="${list[0].id}"]`)?.scrollIntoView({
            block: "center",
            inline: "center",
          });
        }
        if (action === "import-svg") $("#svg-import").click();
        if (action === "raster") await rasterDialog(l);
        if (action === "add-to-cart") api.addToCart();
        if (action === "preview-invitation") $("#preview-button").click();
      } catch (err) {
        error(err);
      }
    });
    scope.listen($("body"), "input", (e) => {
      if (e.target.id === "studio-colour")
        $("#colour-hex").value = e.target.value;
      if (e.target.id === "colour-hex" && /^#[\da-f]{6}$/i.test(e.target.value))
        $("#studio-colour").value = e.target.value;
      if (e.target.id === "font-search") {
        const s = e.target.value.toLowerCase();
        $$('[data-prop="font"] option').forEach(
          (o) => (o.hidden = !o.value.toLowerCase().includes(s)),
        );
      }
      if (e.target.dataset.detail) {
        const l = api
          .getDoc()
          .layers.find((l) => l.id === e.target.dataset.detail);
        if (l && !l.locked) {
          if (!e.target.dataset.recorded) {
            api.record();
            e.target.dataset.recorded = "true";
          }
          l.text = e.target.value;
          l.runs = null;
          api.renderCanvas();
          api.changed();
        }
      }
    });
    scope.listen($("body"), "focusout", (e) => {
      if (e.target.dataset.detail) delete e.target.dataset.recorded;
    });
    scope.listen($("body"), "change", (e) => {
      if (e.target.id === "blend-mode" && api.current())
        mutate(() => (api.current().blend = e.target.value));
      if (e.target.id === "size-preset") {
        const [w, h] = e.target.value.split(",");
        $("#size-unit").value = "px";
        $("#page-width").value = w;
        $("#page-height").value = h;
      }
    });
    scope.listen(
      $("#stage"),
      "pointerdown",
      (e) => {
        if (e.target.isContentEditable) {
          e.stopImmediatePropagation();
          return;
        }
        if (!hand || e.button !== 0) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        pan = {
          x: e.clientX,
          y: e.clientY,
          left: $("#stage").scrollLeft,
          top: $("#stage").scrollTop,
        };
        $("#stage").setPointerCapture(e.pointerId);
      },
      true,
    );
    scope.listen($("#stage"), "pointermove", (e) => {
      if (pan) {
        $("#stage").scrollLeft = pan.left - e.clientX + pan.x;
        $("#stage").scrollTop = pan.top - e.clientY + pan.y;
      }
    });
    scope.listen($("#stage"), "pointerup", () => (pan = null));
    scope.listen($("#stage"), "pointercancel", () => (pan = null));
    scope.listen(
      window,
      "keydown",
      (e) => {
        if (
          api.getDoc() &&
          (e.metaKey || e.ctrlKey) &&
          e.key.toLowerCase() === "s"
        ) {
          e.preventDefault();
          if (api.persist())
            api.message(
              "Draft saved in this browser. Add it to the cart when you’re ready.",
            );
          else
            api.message(
              "Your draft could not be saved. Keep the studio open and free some browser storage.",
              "error",
            );
          return;
        }
        if (
          !api.getDoc() ||
          e.target.matches("input,textarea,select,[contenteditable=true]") ||
          e.target.isContentEditable ||
          scope.querySelector("dialog[open]")
        )
          return;
        const mod = e.metaKey || e.ctrlKey;
        if (!mod) return;
        const key = e.key.toLowerCase(),
          commands = {
            a: "select-all",
            c: "copy",
            v: "paste",
            d: "duplicate-selected",
            g: e.shiftKey ? "ungroup" : "group",
          };
        if (commands[key]) {
          e.preventDefault();
          const temp = document.createElement("button");
          temp.dataset.tool = commands[key];
          temp.hidden = true;
          scope.appendBody(temp);
          temp.click();
          temp.remove();
        }
      },
      true,
    );
    function richText(l) {
      if (!l || l.type !== "text") return;
      dialog(
        "Format words",
        `<p>Select words below, then choose a style. Your wording remains editable as one text layer.</p><div class="property-actions">${["bold", "italic", "underline"].map((k) => `<button type="button" data-rich="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div><div id="rich-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Invitation wording">${l.runs ? l.runs.map((r) => `<span style="font-weight:${r.bold ? 700 : 400};font-style:${r.italic ? "italic" : "normal"};text-decoration:${r.underline ? "underline" : "none"}">${esc(r.text)}</span>`).join("") : esc(l.text)}</div>${button("save-rich", "Apply formatting", 'class="primary"')}`,
      );
      $$("[data-rich]").forEach((b) => {
        scope.listen(b, "pointerdown", (e) => e.preventDefault());
        scope.listen(b, "click", () => {
          document.execCommand(b.dataset.rich);
          $("#rich-editor").focus();
        });
      });
      scope.listen($('[data-tool="save-rich"]'), "click", () => {
        const root = $("#rich-editor"),
          runs = [];
        const walk = (node) => {
          if (node.nodeType === 3) {
            const st = getComputedStyle(node.parentElement);
            runs.push({
              text: node.textContent,
              bold: Number(st.fontWeight) >= 600,
              italic: st.fontStyle === "italic",
              underline: st.textDecorationLine.includes("underline"),
            });
          } else {
            if (node.tagName === "BR")
              runs.push({
                text: "\n",
              });
            for (const child of node.childNodes) walk(child);
            if (["DIV", "P"].includes(node.tagName) && node !== root)
              runs.push({
                text: "\n",
              });
          }
        };
        walk(root);
        const text = runs.map((r) => r.text).join("");
        if (text.length > 2000)
          throw Error("Keep wording below 2,000 characters.");
        mutate(() => {
          l.text = text;
          l.runs = runs;
        });
        closeDialog();
      });
      $("#rich-editor").focus();
    }
    function sanitizeSVG(text) {
      if (text.length > 2000000) throw Error("SVG files must be below 2 MB.");
      const xml = new DOMParser().parseFromString(text, "image/svg+xml");
      if (
        xml.querySelector("parsererror") ||
        xml.documentElement.localName !== "svg"
      )
        throw Error("This is not a valid SVG file.");
      const allowed = new Set([
        "svg",
        "g",
        "path",
        "rect",
        "circle",
        "ellipse",
        "line",
        "polyline",
        "polygon",
        "defs",
        "linearGradient",
        "radialGradient",
        "stop",
        "clipPath",
        "mask",
        "title",
        "desc",
        "text",
        "tspan",
      ]);
      for (const node of [...xml.querySelectorAll("*")]) {
        if (!allowed.has(node.localName)) {
          node.remove();
          continue;
        }
        for (const a of [...node.attributes])
          if (
            a.name.startsWith("on") ||
            ["href", "xlink:href", "style", "class"].includes(a.name) ||
            /url\((?!#[\w-]+\))/i.test(a.value)
          )
            node.removeAttribute(a.name);
      }
      xml.documentElement.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      return new XMLSerializer().serializeToString(xml);
    }
    scope.listen($("#svg-import"), "change", async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      try {
        const raw = sanitizeSVG(await file.text());
        api.addLayer({
          type: "image",
          label: file.name.replace(/\.svg$/i, ""),
          src: toSVG(raw),
          x: 150,
          y: 250,
          w: 300,
          h: 300,
        });
        api.message(
          "SVG imported. Scripts and external resources are excluded; text uses available fonts.",
        );
      } catch (err) {
        error(err);
      }
    });
    scope.listen($("#project-import"), "change", async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      try {
        if (file.size > 20000000) throw Error("Choose a backup below 20 MB.");
        const raw = JSON.parse(await file.text());
        if (raw.format !== "vizha-studio-project" || raw.version !== 1)
          throw Error("Choose a Vizha editable project backup.");
        const d = core.validate(raw.document);
        if (!d)
          throw Error("This backup is damaged or uses an unsupported format.");
        if (
          d.design !== api.getDoc().design ||
          d.language !== api.getDoc().language
        )
          throw Error(
            `Open design ${d.design} in ${d.language} before importing this backup.`,
          );
        for (const page of [d, ...d.pages])
          for (const l of page.layers) {
            if (l.qr) {
              l.src = services.VizhaQR.generate(l.qr).src;
              continue;
            }
            if (svgText(l)) l.src = toSVG(sanitizeSVG(svgText(l)));
            if (l.originalSrc?.startsWith("data:image/svg+xml"))
              l.originalSrc = null;
          }
        previewChange("Review imported project", d);
      } catch (err) {
        error(err);
      }
    });
    function fontUpload() {
      dialog(
        "Use your own font",
        `<p>Upload a WOFF2, WOFF or TTF file, up to 2 MB. The font is saved with this invitation.</p><label class="tool-field">Font file<input id="custom-font" type="file" accept=".woff2,.woff,.ttf"></label><label class="ratio-control"><input type="checkbox" id="font-license"> I have permission to use and embed this font.</label>${button("load-font", "Add font", 'class="primary"')}<p id="font-status" role="status"></p>`,
      );
      $('[data-tool="load-font"]').onclick = async () => {
        const file = $("#custom-font").files[0],
          status = $("#font-status");
        if (!file || !$("#font-license").checked) {
          status.textContent =
            "Choose a font and confirm your permission to use it.";
          notify(status.textContent);
          return;
        }
        if (
          file.size > 2 * 1024 * 1024 ||
          !/\.(woff2?|ttf)$/i.test(file.name)
        ) {
          status.textContent = "Choose a WOFF2, WOFF or TTF smaller than 2 MB.";
          notify(status.textContent);
          return;
        }
        if ((api.getDoc().fonts || []).length >= 4) {
          status.textContent = "A project supports up to four uploaded fonts.";
          notify(status.textContent);
          return;
        }
        try {
          const bytes = await file.arrayBuffer(),
            name =
              "Uploaded " +
              file.name.replace(/[^a-zA-Z0-9 -]/g, " ").slice(0, 40) +
              " " +
              (api.getDoc().fonts?.length || 0),
            font = new FontFace(name, bytes);
          await font.load();
          document.fonts.add(font);
          const reader = new FileReader();
          const src = await new Promise((resolve, reject) => {
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(
              new Blob([bytes], {
                type: "font/" + file.name.split(".").at(-1).toLowerCase(),
              }),
            );
          });
          mutate(() => {
            api.getDoc().fonts ||= [];
            api.getDoc().fonts.push({
              name,
              src,
            });
            if (api.current()?.type === "text") api.current().font = name;
          });
          closeDialog();
        } catch {
          status.textContent =
            "This font could not be opened. Check the file and try again.";
          notify(status.textContent);
        }
      };
    }
    async function rasterDialog(l) {
      if (!l || l.type !== "image" || l.qr || l.locked) return;
      const img = new Image();
      img.src = l.originalSrc || l.src;
      await img.decode();
      const scale = Math.min(
          1,
          1400 / Math.max(img.naturalWidth, img.naturalHeight),
        ),
        w = Math.round(img.naturalWidth * scale),
        h = Math.round(img.naturalHeight * scale);
      dialog(
        "Selective image colour",
        `<p>Choose a source colour or click the image to sample it. Recolour matching pixels across this image, or erase them to reveal the paper. Changes keep a recoverable original.</p><div class="property-row">${input("raster-from", "Source colour", "#ffffff", "color")}${input("raster-to", "New colour", "#681f35", "color")}</div>${input("raster-tolerance", "Colour tolerance", 40, "range", 'min="0" max="150"')}${select(
          "raster-region",
          "Select",
          [
            ["all", "All matching colours"],
            ["connected", "Only the connected area"],
          ],
          "all",
        )}<div class="property-row">${input("raster-x", "Sample X (px)", Math.round(w / 2), "number", `min=0 max=${w - 1}`)}${input("raster-y", "Sample Y (px)", Math.round(h / 2), "number", `min=0 max=${h - 1}`)}</div>${select(
          "raster-mode",
          "Action",
          [
            ["recolour", "Recolour matching pixels"],
            ["erase", "Erase matching pixels"],
          ],
          "recolour",
        )}<canvas id="raster-preview" aria-label="Image preview; use Source colour as an alternative to sampling" width="${w}" height="${h}"></canvas><div class="property-actions">${button("preview-raster", "Preview")}${button("apply-raster", "Apply image change", 'class="primary"')}</div><p class="muted">This colour selection is not object detection. It may also affect similar colours elsewhere in the artwork.</p>`,
      );
      const c = $("#raster-preview"),
        ctx = c.getContext("2d", {
          willReadFrequently: true,
        });
      ctx.drawImage(img, 0, 0, w, h);
      const originalData = ctx.getImageData(0, 0, w, h);
      let previewed = false;
      scope.listen(
        $("#studio-dialog-body"),
        "input",
        () => (previewed = false),
      );
      scope.listen(c, "click", (e) => {
        const r = c.getBoundingClientRect(),
          px = ctx.getImageData(
            Math.floor(((e.clientX - r.left) / r.width) * w),
            Math.floor(((e.clientY - r.top) / r.height) * h),
            1,
            1,
          ).data;
        $("#raster-x").value = Math.floor(((e.clientX - r.left) / r.width) * w);
        $("#raster-y").value = Math.floor(((e.clientY - r.top) / r.height) * h);
        $("#raster-from").value =
          "#" +
          [...px]
            .slice(0, 3)
            .map((v) => v.toString(16).padStart(2, "0"))
            .join("");
      });
      $('[data-tool="preview-raster"]').onclick = () => {
        const from = $("#raster-from")
            .value.slice(1)
            .match(/../g)
            .map((v) => parseInt(v, 16)),
          to = $("#raster-to")
            .value.slice(1)
            .match(/../g)
            .map((v) => parseInt(v, 16)),
          t = Number($("#raster-tolerance").value),
          data = new ImageData(new Uint8ClampedArray(originalData.data), w, h);
        const mask = new Uint8Array(w * h),
          matches = (index) =>
            Math.hypot(
              ...from.map((v, j) => v - originalData.data[index * 4 + j]),
            ) <= t;
        if ($("#raster-region").value === "connected") {
          const start =
              Math.floor(num($("#raster-y").value, 0, h - 1)) * w +
              Math.floor(num($("#raster-x").value, 0, w - 1)),
            queue = new Uint32Array(w * h);
          let head = 0,
            tail = 0;
          if (matches(start)) {
            queue[tail++] = start;
            mask[start] = 1;
          }
          while (head < tail) {
            const q = queue[head++],
              x = q % w,
              y = Math.floor(q / w);
            for (const n of [
              x > 0 ? q - 1 : -1,
              x < w - 1 ? q + 1 : -1,
              y > 0 ? q - w : -1,
              y < h - 1 ? q + w : -1,
            ])
              if (n >= 0 && !mask[n] && matches(n)) {
                mask[n] = 1;
                queue[tail++] = n;
              }
          }
        } else
          for (let index = 0; index < mask.length; index++)
            mask[index] = matches(index) ? 1 : 0;
        for (let i = 0; i < data.data.length; i += 4) {
          if (!mask[i / 4]) continue;
          const distance = Math.hypot(
            ...from.map((v, j) => v - data.data[i + j]),
          );
          if (distance > t) continue;
          if ($("#raster-mode").value === "erase") data.data[i + 3] = 0;
          else {
            const shade =
              (data.data[i] + data.data[i + 1] + data.data[i + 2]) /
              (from.reduce((a, b) => a + b, 0) || 1);
            to.forEach((v, j) => (data.data[i + j] = Math.min(255, v * shade)));
          }
        }
        ctx.putImageData(data, 0, 0);
        previewed = true;
      };
      $('[data-tool="apply-raster"]').onclick = () => {
        if (!previewed) {
          api.message("Preview the colour selection before applying.");
          return;
        }
        mutate(() => {
          l.originalSrc ||= l.src;
          l.src = c.toDataURL("image/png");
        });
        closeDialog();
      };
    }
    scope.listen(window, "storage", (e) => {
      const d = api.getDoc();
      if (
        !d ||
        api.isCartSession() ||
        e.key !== core.key(d.design, d.language) ||
        e.newValue === lastSaved
      )
        return;
      conflict = true;
      $("#save-status").textContent =
        "Another tab changed this design · review before saving";
      dialog(
        "Another tab saved this design",
        "<p>Your current work is still open here. Choose which version to keep.</p>" +
          button("keep-local", "Keep this tab’s version") +
          button("load-other", "Open the other tab’s version"),
      );
      $('[data-tool="keep-local"]').onclick = () => {
        conflict = false;
        api.persist();
        closeDialog();
      };
      $('[data-tool="load-other"]').onclick = () => {
        const next = core.read(d.design, d.language);
        if (next) {
          conflict = false;
          api.record();
          api.replaceDoc(next);
          closeDialog();
        }
      };
    });
    services.VizhaArtworkLibrary({
      message: api.message,
      add(m) {
        const d = api.getDoc(),
          target = d.layers.find((l) => l.id === assetTarget),
          scale = Math.min(
            (target?.w || 240) / m.width,
            (target?.h || 240) / m.height,
          ),
          w = m.width * scale,
          h = m.height * scale;
        if (target && !target.locked && !target.qr) {
          mutate(
            () =>
              Object.assign(target, {
                label: m.name,
                src: m.src,
                originalSrc: m.src,
                photo: false,
                w,
                h,
                x: target.x + (target.w - w) / 2,
                y: target.y + (target.h - h) / 2,
                aspectLocked: true,
              }),
            "Artwork replaced.",
          );
          assetTarget = null;
          $("#asset-replace-note")?.remove();
        } else
          return api.addLayer({
            type: "image",
            label: m.name,
            src: m.src,
            originalSrc: m.src,
            w,
            h,
            x: (d.width - w) / 2,
            y: (d.height - h) / 2,
            aspectLocked: true,
            sourceWidth: m.width,
            sourceHeight: m.height,
          });
      },
    });
    let draggedLayer = null;
    scope.listen($("#layer-list"), "dragstart", (e) => {
      const row = e.target.closest("[data-row]");
      if (!row) return;
      draggedLayer = row.dataset.row;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", draggedLayer);
    });
    scope.listen($("#layer-list"), "dragover", (e) => {
      if (draggedLayer) e.preventDefault();
    });
    scope.listen($("#layer-list"), "drop", (e) => {
      e.preventDefault();
      const row = e.target.closest("[data-row]"),
        d = api.getDoc();
      if (!row || !draggedLayer || row.dataset.row === draggedLayer) return;
      const from = d.layers.find((l) => l.id === draggedLayer),
        to = d.layers.find((l) => l.id === row.dataset.row);
      if (!from || from.locked) return;
      mutate(() => {
        d.layers = d.layers.filter((l) => l !== from);
        d.layers.splice(d.layers.indexOf(to), 0, from);
      });
      draggedLayer = null;
    });
    scope.listen($("#layer-list"), "dragend", () => (draggedLayer = null));
    let marquee = null;
    scope.listen(
      $("#stage"),
      "pointerdown",
      (e) => {
        if (
          hand ||
          e.button !== 0 ||
          e.target.closest("[data-layer]") ||
          e.target.isContentEditable
        )
          return;
        const card = $("#canvas-wrap .studio-card"),
          r = card?.getBoundingClientRect();
        if (!r) return;
        marquee = {
          x: e.clientX,
          y: e.clientY,
          rect: r,
          add: e.shiftKey,
          old: api.selectedLayers().map((l) => l.id),
        };
      },
      true,
    );
    scope.listen($("#stage"), "pointermove", (e) => {
      if (
        !marquee ||
        Math.abs(e.clientX - marquee.x) + Math.abs(e.clientY - marquee.y) < 5
      )
        return;
      let box = $("#selection-marquee");
      if (!box) {
        box = document.createElement("div");
        box.id = "selection-marquee";
        scope.appendBody(box);
      }
      Object.assign(box.style, {
        left: Math.min(e.clientX, marquee.x) + "px",
        top: Math.min(e.clientY, marquee.y) + "px",
        width: Math.abs(e.clientX - marquee.x) + "px",
        height: Math.abs(e.clientY - marquee.y) + "px",
      });
    });
    scope.listen($("#stage"), "pointerup", (e) => {
      if (!marquee) return;
      const m = marquee;
      marquee = null;
      $("#selection-marquee")?.remove();
      if (Math.abs(e.clientX - m.x) + Math.abs(e.clientY - m.y) < 5) return;
      const z = api.getZoom(),
        left = (Math.min(m.x, e.clientX) - m.rect.left) / z,
        right = (Math.max(m.x, e.clientX) - m.rect.left) / z,
        top = (Math.min(m.y, e.clientY) - m.rect.top) / z,
        bottom = (Math.max(m.y, e.clientY) - m.rect.top) / z;
      api.setSelection([
        ...new Set([
          ...(m.add ? m.old : []),
          ...api
            .getDoc()
            .layers.filter(
              (l) =>
                !l.hidden &&
                l.x >= left &&
                l.y >= top &&
                l.x + l.w <= right &&
                l.y + l.h <= bottom,
            )
            .map((l) => l.id),
        ]),
      ]);
    });
    scope.listen($("#stage"), "pointercancel", () => {
      marquee = null;
      $("#selection-marquee")?.remove();
    });
    $("#add-panel").insertAdjacentHTML(
      "beforeend",
      group(
        "Draw your own detail",
        `<p class="muted">Add a small hand-drawn flourish. A straight line and shape tools are available above as alternatives.</p>${button("draw", "Open drawing pad")}`,
      ),
    );

    function drawing() {
      dialog(
        "Draw a finishing touch",
        `<div class="property-row">${input("draw-colour", "Ink", "#b58d48", "color")}${input("draw-width", "Stroke width", 3, "number", "min=1 max=20")}</div><canvas id="drawing-pad" width="500" height="300" aria-label="Drawing pad"></canvas><p class="muted">Draw with a mouse or touch. You can also enter points as x,y pairs, separated by spaces.</p>${input("draw-points", "Points", "40,180 120,80 220,180 320,80 430,180")}${button("draw-points", "Draw entered points")}${button("clear-drawing", "Clear")}${button("add-drawing", "Add to invitation", 'class="primary"')}`,
      );
      const c = $("#drawing-pad"),
        ctx = c.getContext("2d");
      let paths = [],
        current = null;
      const paint = () => {
        ctx.clearRect(0, 0, 500, 300);
        for (const path of paths) {
          ctx.beginPath();
          ctx.strokeStyle = path.color;
          ctx.lineWidth = path.width;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          path.points.forEach(([x, y], i) =>
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y),
          );
          ctx.stroke();
        }
      };
      const point = (e) => {
        const r = c.getBoundingClientRect();
        return [
          num(((e.clientX - r.left) / r.width) * 500, 0, 500),
          num(((e.clientY - r.top) / r.height) * 300, 0, 300),
        ];
      };
      c.onpointerdown = (e) => {
        e.preventDefault();
        current = {
          color: $("#draw-colour").value,
          width: num($("#draw-width").value, 1, 20),
          points: [point(e)],
        };
        paths.push(current);
        c.setPointerCapture(e.pointerId);
      };
      c.onpointermove = (e) => {
        if (current) {
          current.points.push(point(e));
          paint();
        }
      };
      c.onpointerup = c.onpointercancel = () => (current = null);
      $('[data-tool="clear-drawing"]').onclick = () => {
        paths = [];
        paint();
      };
      $('[data-tool="draw-points"]').onclick = () => {
        const pts = $("#draw-points")
          .value.trim()
          .split(/\s+/)
          .map((v) => v.split(",").map(Number));
        if (
          pts.length < 2 ||
          pts.length > 200 ||
          pts.some((p) => p.length !== 2 || p.some((n) => !Number.isFinite(n)))
        ) {
          api.message(
            "Enter at least two x,y pairs, for example 40,180 120,80.",
          );
          return;
        }
        paths.push({
          color: $("#draw-colour").value,
          width: num($("#draw-width").value, 1, 20),
          points: pts.map(([x, y]) => [num(x, 0, 500), num(y, 0, 300)]),
        });
        paint();
      };
      $('[data-tool="add-drawing"]').onclick = () => {
        if (!paths.some((p) => p.points.length > 1)) {
          api.message("Draw a line or enter points first.");
          return;
        }
        const src = toSVG(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300" fill="none" stroke-linecap="round" stroke-linejoin="round">${paths.map((p) => `<polyline points="${p.points.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}" stroke="${p.color}" stroke-width="${p.width}"/>`).join("")}</svg>`,
        );
        api.addLayer({
          type: "image",
          src,
          label: "Hand-drawn detail",
          w: 300,
          h: 180,
          x: 150,
          y: 300,
        });
        closeDialog();
      };
    }
    async function extractPalette(layer) {
      if (!layer?.src) throw Error("Select a photo or artwork layer first.");
      const img = new Image();
      img.src = layer.src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 80;
      c.height = 80;
      const ctx = c.getContext("2d", {
        willReadFrequently: true,
      });
      ctx.drawImage(img, 0, 0, 80, 80);
      const data = ctx.getImageData(0, 0, 80, 80).data,
        map = new Map();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const color =
          "#" +
          [data[i], data[i + 1], data[i + 2]]
            .map((v) =>
              Math.min(255, Math.round(v / 24) * 24)
                .toString(16)
                .padStart(2, "0"),
            )
            .join("");
        map.set(color, (map.get(color) || 0) + 1);
      }
      const colors = [...map.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([c]) => c);
      colors.forEach(remember);
      dialog(
        "Colours from your image",
        `<p>These colours are now in Recent colours. Select a text or artwork layer to use them.</p>${swatches(colors)}`,
      );
    }
    async function sampleCanvas() {
      const result = await services.VizhaStudioExport.canvas(api.getDoc(), 1);
      dialog(
        "Pick a colour from your invitation",
        `<p>Click the image to sample a pixel, or enter its X and Y position.</p><canvas id="colour-sampler" width="${result.canvas.width}" height="${result.canvas.height}" aria-label="Invitation colour sampling preview"></canvas><div class="property-row">${input("sample-x", "X position", 0, "number", "min=0")}${input("sample-y", "Y position", 0, "number", "min=0")}</div>${input("sample-result", "Sampled HEX", "#681f35")}${button("sample-pixel", "Sample position")}${button("sample-apply", "Apply sampled colour", 'class="primary"')}`,
      );
      const c = $("#colour-sampler"),
        ctx = c.getContext("2d", {
          willReadFrequently: true,
        });
      ctx.drawImage(result.canvas, 0, 0);
      const sample = () => {
        const x = Math.floor(num($("#sample-x").value, 0, c.width - 1)),
          y = Math.floor(num($("#sample-y").value, 0, c.height - 1)),
          rgb = ctx.getImageData(x, y, 1, 1).data;
        $("#sample-result").value =
          "#" +
          [...rgb]
            .slice(0, 3)
            .map((v) => v.toString(16).padStart(2, "0"))
            .join("");
      };
      c.onclick = (e) => {
        const r = c.getBoundingClientRect();
        $("#sample-x").value = Math.round(
          ((e.clientX - r.left) / r.width) * c.width,
        );
        $("#sample-y").value = Math.round(
          ((e.clientY - r.top) / r.height) * c.height,
        );
        sample();
      };
      $('[data-tool="sample-pixel"]').onclick = sample;
      $('[data-tool="sample-apply"]').onclick = () => {
        try {
          applyColour($("#sample-result").value);
          closeDialog();
        } catch (err) {
          error(err);
        }
      };
    }
    async function storageManager() {
      const assets = await db("getAll", undefined, "assets");
      dialog(
        "Original uploads on this device",
        `<p>Removing an original file here keeps the optimised copies already on your invitations. Add your invitation to the cart before leaving the studio.</p>${assets.length ? assets.map((a) => `<div class="saved-project"><div><strong>${esc(a.name)}</strong><small>${Math.round((a.file?.size || 0) / 1024)} KB</small></div>${button("remove-asset", "Remove original", `data-original="${a.id}"`)}</div>`).join("") : "<p>No original uploads stored.</p>"}`,
      );
      $$("[data-original]").forEach(
        (b) =>
          (b.onclick = async () => {
            const a = assets.find((a) => a.id === b.dataset.original);
            if (b.dataset.tool === "download-asset") download(a.file, a.name);
            else {
              await db("delete", a.id, "assets");
              storageManager();
            }
          }),
      );
    }
    scope.listen($("body"), "click", async (e) => {
      const b = e.target.closest("[data-tool]");
      if (!b || !api.getDoc()) return;
      try {
        if (b.dataset.tool === "draw") drawing();
        if (b.dataset.tool === "extract-palette")
          await extractPalette(api.current());
        if (b.dataset.tool === "canvas-picker") await sampleCanvas();
        if (b.dataset.tool === "storage") await storageManager();
      } catch (err) {
        error(err);
      }
    });
    function bilingual() {
      const source = api.getDoc();
      dialog(
        "Copy layout to another language",
        `<p>This copies the current page’s positions and styles. Existing wording in the destination language is kept when its labels match. Other wording is copied as-is; nothing is translated automatically.</p>${select(
          "copy-language",
          "Destination language",
          Object.entries({
            ta: "Tamil",
            te: "Telugu",
            kn: "Kannada",
            ml: "Malayalam",
            hi: "Hindi",
            en: "English",
          }).filter(([k]) => k !== source.language),
          source.language === "en" ? "ta" : "en",
        )}${button("prepare-language-copy", "Review destination", 'class="primary"')}<div id="language-copy-preview"></div><p id="language-copy-status" role="status"></p>`,
      );
      let next = null,
        previous = null;
      $('[data-tool="prepare-language-copy"]').onclick = () => {
        const lang = $("#copy-language").value;
        previous = core.read(source.design, lang);
        next = copy(source);
        next.language = lang;
        next.pages = [];
        next.pageId = "page-main";
        next.pageOrder = 0;
        for (const layer of next.layers) {
          const existing = previous?.layers.find(
            (l) => l.type === "text" && l.label === layer.label,
          );
          if (existing) {
            layer.text = existing.text;
            layer.runs = existing.runs;
            layer.font = existing.font;
          }
        }
        $("#language-copy-preview").innerHTML =
          `<div class="change-preview">${core.markup(next)}</div>${button("apply-language-copy", "Save this language layout")}`;
        $('[data-tool="apply-language-copy"]').onclick = async () => {
          try {
            if (previous)
              await db("put", {
                id: api.uid(),
                name: "Before language layout copy",
                time: Date.now(),
                doc: previous,
              });
            if (!core.save(next))
              throw Error(
                "The destination could not be saved. Keep the studio open and free some browser storage.",
              );
            $("#language-copy-status").textContent =
              "Layout saved. Use Invitation language to open and review its wording.";
            $('[data-tool="apply-language-copy"]').disabled = true;
          } catch (err) {
            $("#language-copy-status").textContent = err.message;
            notify(err.message);
          }
        };
      };
      $("#copy-language").onchange = () => {
        next = null;
        $("#language-copy-preview").innerHTML = "";
      };
    }
    function guestCopies() {
      const d = api.getDoc(),
        texts = d.layers.filter((l) => l.type === "text" && !l.locked);
      dialog(
        "Personalise copies for your guests",
        `<p>Choose the text layer that contains your guest greeting. Each name replaces that layer in a separate watermarked PDF page. Your invitation stays unchanged.</p>${select(
          "guest-layer",
          "Replace this text layer",
          texts.map((l) => [l.id, esc(l.label)]),
          texts.find((l) => /guest/i.test(l.label))?.id || texts[0]?.id,
        )}<label class="tool-field">Guest names · one per line<textarea id="guest-names" rows="5" maxlength="3000"></textarea></label><label class="ratio-control"><input type="checkbox" id="guest-confirm"> I have checked the selected layer and guest names.</label>${button("generate-guests", "Create guest proof PDF", 'class="primary"')}<p id="guest-progress" role="status"></p>`,
      );
      $('[data-tool="generate-guests"]').onclick = async () => {
        const status = $("#guest-progress"),
          names = $("#guest-names")
            .value.split("\n")
            .map((s) => s.trim())
            .filter(Boolean);
        if (
          !names.length ||
          names.length > 20 ||
          names.some((n) => n.length > 100) ||
          !$("#guest-confirm").checked
        ) {
          status.textContent =
            "Enter 1–20 names (up to 100 characters each) and confirm your review.";
          return;
        }
        const b = $('[data-tool="generate-guests"]');
        b.disabled = true;
        try {
          const canvases = [];
          for (const [i, name] of names.entries()) {
            if (!$("#guest-progress")) return;
            status.textContent = `Preparing ${i + 1} of ${names.length}…`;
            const page = copy(d),
              layer = page.layers.find((l) => l.id === $("#guest-layer").value);
            layer.text = name;
            layer.runs = null;
            const result = await services.VizhaStudioExport.canvas(page, 1);
            if (
              result.warnings.some((w) =>
                w.startsWith(layer.label + ": wording"),
              )
            )
              throw Error(
                `“${name}” does not fit. Enlarge the guest text box before creating copies.`,
              );
            const qr = await services.VizhaStudioExport.verifyQR(
              result.canvas,
              page,
            );
            if (qr.some((q) => !q.ok))
              throw Error(
                "A QR code could not be read. Fix it in the invitation before creating copies.",
              );
            canvases.push(result.canvas);
          }
          const pdf = await services.VizhaStudioExport.pdf(canvases);
          download(pdf, "Vizha-guest-proofs.pdf");
          status.textContent =
            "Guest proofs downloaded. Review each page before sharing.";
        } catch (err) {
          status.textContent = err.message;
          notify(err.message);
        } finally {
          b.disabled = false;
        }
      };
    }
    scope.listen($("body"), "click", (e) => {
      const b = e.target.closest("[data-tool]");
      if (!b || !api.getDoc()) return;
      if (b.dataset.tool === "bilingual") bilingual();
      if (b.dataset.tool === "guest-copies") guestCopies();
    });
    scope.listen($("#workspace"), "click", (e) => {
      const b = e.target.closest("[data-decoration]");
      if (!b || !assetTarget) return;
      const l = api.getDoc().layers.find((l) => l.id === assetTarget);
      if (!l || l.locked || l.qr) return;
      e.stopImmediatePropagation();
      const img = b.querySelector("img"),
        name = b.querySelector("span")?.textContent || "Decoration";
      mutate(
        () =>
          Object.assign(l, {
            src: img.src,
            originalSrc: img.src,
            label: name,
            photo: false,
          }),
        "Decoration replaced.",
      );
      assetTarget = null;
      $("#asset-replace-note")?.remove();
    });
    return {
      async recover(id, lang) {
        let raw;
        try {
          raw = localStorage.getItem(core.key(id, lang));
        } catch {
          return null;
        }
        if (!raw) return null;
        try {
          const p = (await db("getAll")).find(
            (p) => p.id === `recovery-${id}-${lang}`,
          );
          if (p) {
            const d = core.validate(p.doc);
            if (d) {
              api.message("Recovered your last saved device snapshot.");
              return d;
            }
          }
        } catch {}
        const err = Error(
          "Your saved draft could not be read. It has been kept unchanged. Return to the collection to choose another design.",
        );
        err.damagedDraft = raw;
        throw err;
      },
      properties,
      render,
      mobile,
      snapping: () => snap,
      conflicted: () => conflict,
      tab(name) {
        tabName = name;
        if (name !== "add") {
          assetTarget = null;
          $("#asset-replace-note")?.remove();
        }
        if (name === "colours") renderColours();
        if (name === "details") renderDetails();
        if (name === "pages") renderPages();
        if (name === "projects") renderProjects();
      },
      async opened() {
        conflict = false;
        scope.clearTimeout(snapshotTimer);
        const opening = api.getDoc();
        opening.pageId ||= "page-main";
        opening.pageOrder ??= 0;
        lastSaved = JSON.stringify(opening);
        try {
          const seed = copy(await api.seed());
          if (api.getDoc() === opening) original = seed;
        } catch {
          if (api.getDoc() === opening) original = copy(opening);
        }
        if (api.getDoc() === opening) {
          render();
          const projectId = new URLSearchParams(location.search).get("project");
          if (projectId) {
            const p = await db("get", projectId);
            if (
              p?.doc.design === opening.design &&
              p?.doc.language === opening.language
            )
              previewChange("Open saved project", core.validate(p.doc));
            const url = new URL(location.href);
            url.searchParams.delete("project");
            history.replaceState(null, "", url);
          }
        }
      },
      changing() {
        scope.clearTimeout(snapshotTimer);
        snapshotTimer = scope.setTimeout(
          () => snapshot("Automatic recovery", true).catch(() => {}),
          2500,
        );
      },
      saved() {
        lastSaved = JSON.stringify(api.getDoc());
      },
      getDoc: () => api.getDoc(),
      sanitizeSVG,
      svgColours,
      selectAll,
      arrange,
      distribute,
      applyColour,
      mutate,
      db,
      dialog,
      download,
    };
  };
}
