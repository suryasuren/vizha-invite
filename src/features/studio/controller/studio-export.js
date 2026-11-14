import { notify } from "@/lib/notifications";
export default function initialize(scope, services) {
  services.VizhaStudioExport = (() => {
    const core = services.VizhaStudio,
      cache = new Map();
    let openedId = 0;
    const dataURL = (blob) =>
      new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
      });
    async function embedded(url) {
      if (url.startsWith("data:")) return url;
      if (!cache.has(url) && cache.size >= 48)
        cache.delete(cache.keys().next().value);
      if (!cache.has(url))
        cache.set(
          url,
          services.VizhaNetwork.blob(url)
            .then(dataURL)
            .catch((e) => {
              cache.delete(url);
              throw e;
            }),
        );
      return cache.get(url);
    }
    async function fontCSS(doc) {
      const css =
          (await services.VizhaNetwork.text("/assets/fonts.css")) +
          [...document.styleSheets]
            .flatMap((sheet) => {
              try {
                return [...sheet.cssRules]
                  .filter((rule) => rule.type === CSSRule.FONT_FACE_RULE)
                  .map((rule) => rule.cssText);
              } catch {
                return [];
              }
            })
            .join("\n"),
        families = new Set(
          doc.layers.filter((l) => l.type === "text").map((l) => l.font),
        );
      const allText = doc.layers
        .filter((l) => l.type === "text")
        .map((l) => l.text)
        .join(" ");
      for (const [range, font] of [
        [/[\u0B80-\u0BFF]/, "Noto Sans Tamil"],
        [/[\u0C00-\u0C7F]/, "Noto Sans Telugu"],
        [/[\u0C80-\u0CFF]/, "Noto Sans Kannada"],
        [/[\u0D00-\u0D7F]/, "Noto Sans Malayalam"],
        [/[\u0900-\u097F]/, "Noto Sans Devanagari"],
      ])
        if (range.test(allText)) families.add(font);
      const blocks = css.match(/@font-face\s*\{[^}]+\}/g) || [];
      const chosen = blocks.filter((b) =>
        [...families].some(
          (f) => b.includes("'" + f + "'") || b.includes('"' + f + '"'),
        ),
      );
      return (
        core.customFonts(doc) +
        (
          await Promise.all(
            chosen.map(async (b) => {
              for (const m of b.matchAll(/url\(([^)]+)\)/g)) {
                const src = m[1].replace(/['"]/g, "");
                b = b.replace(
                  m[0],
                  `url("${await embedded(new URL(src, location.origin + "/assets/fonts.css").href)}")`,
                );
              }
              return b.replace(/font-display:[^;]+;/g, "");
            }),
          )
        ).join("\n")
      );
    }
    async function canvas(doc, scale = 2) {
      if (doc.width * doc.height * scale * scale > 24000000)
        throw Error(
          "Choose a smaller export size; this image exceeds 24 million pixels.",
        );
      const host = document.createElement("div");
      host.style.cssText = `position:fixed;left:-20000px;top:0;width:${doc.width}px;pointer-events:none`;
      host.innerHTML = core.markup(doc);
      scope.appendBody(host);
      try {
        const card = host.firstElementChild;
        card.style.width = doc.width + "px";
        card.style.height = doc.height + "px";
        await Promise.all(
          doc.layers
            .filter((l) => l.type === "text")
            .map((l) =>
              document.fonts.load(
                `${l.italic ? "italic" : "normal"} ${l.weight} ${l.size}px "${l.font}"`,
                l.text || "A",
              ),
            ),
        );
        await document.fonts.ready;
        await Promise.all(
          [...card.querySelectorAll("img")].map(async (img) => {
            img.src = await embedded(img.src);
            await img.decode();
          }),
        );
        const warnings = [];
        for (const l of doc.layers.filter((l) => !l.hidden)) {
          if (
            l.x < 0 ||
            l.y < 0 ||
            l.x + l.w > doc.width + 1 ||
            l.y + l.h > doc.height + 1
          )
            warnings.push(l.label + ": extends beyond the page.");
          const text = card.querySelector(
            `[data-layer="${l.id}"] .studio-text-content`,
          );
          if (text && text.scrollHeight > l.h - (l.padding || 0) * 2 + 3)
            warnings.push(l.label + ": wording extends beyond its text box.");
          if (
            l.photo &&
            l.sourceWidth &&
            (l.sourceWidth < l.w * scale || l.sourceHeight < l.h * scale)
          )
            warnings.push(
              l.label + ": photo may look soft at this output size.",
            );
        }
        const cloned = card.cloneNode(true),
          source = [card, ...card.querySelectorAll("*")],
          dest = [cloned, ...cloned.querySelectorAll("*")];
        for (let i = 0; i < source.length; i++) {
          const st = getComputedStyle(source[i]);
          for (const property of st) {
            if (property.startsWith("--")) continue;
            dest[i].style.setProperty(property, st.getPropertyValue(property));
          }
          dest[i].removeAttribute("tabindex");
          dest[i].removeAttribute("role");
          if (source[i].tagName === "IMG")
            dest[i].setAttribute("src", source[i].src);
          const bg = st.backgroundImage;
          if (bg && bg !== "none") {
            let next = bg;
            for (const m of bg.matchAll(/url\("?([^"\)]+)"?\)/g))
              next = next.replace(m[0], `url("${await embedded(m[1])}")`);
            dest[i].style.backgroundImage = next;
          }
        }
        cloned.style.margin = "0";
        cloned.style.transform = "none";
        cloned.style.width = doc.width + "px";
        cloned.style.height = doc.height + "px";
        cloned.style.containerType = "normal";
        const css = document.createElement("style");
        css.textContent = await fontCSS(doc);
        cloned.prepend(css);
        const html = new XMLSerializer().serializeToString(cloned),
          svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}"><foreignObject width="100%" height="100%">${html}</foreignObject></svg>`;
        const image = new Image();
        image.src =
          "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        await image.decode();
        const c = document.createElement("canvas");
        c.width = Math.round(doc.width * scale);
        c.height = Math.round(doc.height * scale);
        const ctx = c.getContext("2d", {
          willReadFrequently: true,
        });
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(image, 0, 0, c.width, c.height);
        ctx.getImageData(0, 0, 1, 1);
        return {
          canvas: c,
          warnings,
        };
      } finally {
        host.remove();
      }
    }
    async function verifyQR(c, doc) {
      const scale = c.width / doc.width,
        results = [];
      for (const l of doc.layers.filter((l) => l.qr && !l.hidden)) {
        const angle = (l.rotation * Math.PI) / 180,
          w =
            (Math.abs(l.w * Math.cos(angle)) +
              Math.abs(l.h * Math.sin(angle))) *
            scale,
          h =
            (Math.abs(l.w * Math.sin(angle)) +
              Math.abs(l.h * Math.cos(angle))) *
            scale,
          pad = 12 * scale,
          x = Math.max(0, Math.floor((l.x + l.w / 2) * scale - w / 2 - pad)),
          y = Math.max(0, Math.floor((l.y + l.h / 2) * scale - h / 2 - pad)),
          cw = Math.min(c.width - x, Math.ceil(w + pad * 2)),
          ch = Math.min(c.height - y, Math.ceil(h + pad * 2));
        if (cw <= 0 || ch <= 0) {
          results.push({
            label: l.label,
            ok: false,
          });
          continue;
        }
        const image = c.getContext("2d").getImageData(x, y, cw, ch),
          code = services.jsQR(image.data, image.width, image.height, {
            inversionAttempts: "attemptBoth",
          }),
          expected = services.VizhaQR.payload(l.qr);
        const modules = services.VizhaQR.generate(l.qr).modules;
        results.push({
          label: l.label,
          ok: code?.data === expected,
          destination: expected,
          modulePixels: (l.w * scale) / (modules + 8),
        });
      }
      return results;
    }
    const blob = (c, type = "image/png", quality = 0.94) =>
      new Promise((resolve, reject) =>
        c.toBlob(
          (v) =>
            v ? resolve(v) : reject(Error("The image could not be encoded.")),
          type,
          quality,
        ),
      );
    async function pdf(canvases) {
      const enc = new TextEncoder(),
        parts = [],
        offsets = [0];
      let size = 0;
      const append = (s) => {
          const b = typeof s === "string" ? enc.encode(s) : s;
          parts.push(b);
          size += b.length;
        },
        obj = (id, content) => {
          offsets[id] = size;
          append(`${id} 0 obj\n`);
          append(content);
          append("\nendobj\n");
        };
      append("%PDF-1.4\n");
      obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
      obj(
        2,
        `<< /Type /Pages /Kids [${canvases.map((_, i) => 3 + i * 3 + " 0 R").join(" ")}] /Count ${canvases.length} >>`,
      );
      for (const [i, c] of canvases.entries()) {
        const id = 3 + i * 3,
          w = c.width * 0.24,
          h = c.height * 0.24,
          jpg = new Uint8Array(
            await (await blob(c, "image/jpeg", 0.97)).arrayBuffer(),
          );
        obj(
          id,
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im${i} ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`,
        );
        offsets[id + 1] = size;
        append(
          `${id + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`,
        );
        append(jpg);
        append("\nendstream\nendobj\n");
        const command = `q ${w} 0 0 ${h} 0 0 cm /Im${i} Do Q`;
        obj(
          id + 2,
          `<< /Length ${enc.encode(command).length} >>\nstream\n${command}\nendstream`,
        );
      }
      const xref = size,
        count = 3 + canvases.length * 3;
      append(`xref\n0 ${count}\n0000000000 65535 f \n`);
      for (let i = 1; i < count; i++)
        append(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
      append(
        `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`,
      );
      return new Blob(parts, {
        type: "application/pdf",
      });
    }
    async function open(api, ui) {
      const viewId = ++openedId;
      const d = JSON.parse(JSON.stringify(api.getDoc()));
      const sample = services.InvitationPreview.content(
          api.getProduct(),
          d.language,
        ),
        reviewFields = d.layers.filter(
          (l) =>
            l.type === "text" &&
            /^(Name [12]|Date|Time|Venue|Invitation heading)$/.test(l.label),
        ),
        hasSample = reviewFields.some(
          (l) =>
            l.text === sample?.date ||
            l.text === sample?.place ||
            sample?.people?.includes(l.text),
        );
      let result = null,
        file = null,
        qr = [],
        revision = 0;
      const $ = (s) => scope.querySelector(s);
      ui.dialog(
        "Review & download",
        `<p>Download a watermarked proof to review or share. Your editable project stays in Projects.</p>${hasSample ? '<p class="tool-warning">Some wording matches the original example. Please check that it is right for your celebration.</p>' : ""}<details class="studio-section"><summary>Review your event details</summary><dl class="shortcut-list">${reviewFields.map((l) => `<dt>${ui.esc(l.label)}</dt><dd>${ui.esc(l.text)}</dd>`).join("")}</dl></details><div class="property-row"><label class="tool-field">Format<select id="export-format"><option value="png">PNG · crisp digital image</option><option value="jpeg">JPG · smaller image</option><option value="pdf">PDF · all pages</option></select></label><label class="tool-field">Size<select id="export-scale"><option value="1">Original · ${d.width} × ${d.height}</option><option value="2" selected>2× · ${d.width * 2} × ${d.height * 2}</option><option value="3">3× · ${d.width * 3} × ${d.height * 3}</option></select></label></div>${ui.button("prepare-export", "Prepare & check proof", 'id="prepare-export" class="primary"')}<p id="export-status" role="status"></p><div id="export-preview"></div><ul id="export-checks"></ul><label class="ratio-control"><input type="checkbox" id="proof-confirm"> I have checked names, dates, venue and wording.</label><div class="property-actions">${ui.button("save-export", "Download proof", 'id="save-export" disabled')}${ui.button("share-export", "Share", 'id="share-export" disabled')}</div><p class="muted">PDF is a raster RGB proof at 300 pixels per inch. It does not include printer-specific colour profiles or bleed. Test QR codes on a phone before sharing.</p>`,
      );
      const invalidate = () => {
        revision++;
        file = null;
        $("#proof-confirm").checked = false;
        $("#save-export").disabled = true;
        $("#share-export").disabled = true;
        $("#export-status").textContent =
          "Prepare the proof again after changing the format or size.";
      };
      $("#export-format").onchange = invalidate;
      $("#export-scale").onchange = invalidate;
      $("#prepare-export").onclick = async () => {
        const prepare = $("#prepare-export"),
          renderVersion = ++revision;
        prepare.disabled = true;
        $("#export-status").textContent =
          "Rendering fonts, images and watermarks…";
        file = null;
        $("#save-export").disabled = true;
        $("#share-export").disabled = true;
        try {
          const scale = Number($("#export-scale").value),
            format = $("#export-format").value,
            pages =
              format === "pdf"
                ? [d, ...(d.pages || [])].sort(
                    (a, b) => (a.pageOrder || 0) - (b.pageOrder || 0),
                  )
                : [d],
            canvases = [],
            warnings = [];
          qr = [];
          for (const [i, page] of pages.entries()) {
            result = await canvas(page, scale);
            if (
              viewId !== openedId ||
              renderVersion !== revision ||
              !$("#export-status")
            )
              return;
            canvases.push(result.canvas);
            warnings.push(...result.warnings.map((w) => `Page ${i + 1}: ${w}`));
            qr.push(...(await verifyQR(result.canvas, page)));
          }
          const preparedFile =
            format === "pdf"
              ? await pdf(canvases)
              : await blob(
                  canvases[0],
                  format === "jpeg" ? "image/jpeg" : "image/png",
                );
          if (format === "jpeg") {
            const img = new Image();
            img.src = await dataURL(preparedFile);
            await img.decode();
            const c = document.createElement("canvas");
            c.width = img.width;
            c.height = img.height;
            c.getContext("2d").drawImage(img, 0, 0);
            qr = await verifyQR(c, d);
          }
          if (format === "pdf") {
            qr = [];
            for (const [i, c] of canvases.entries()) {
              const img = new Image();
              img.src = await dataURL(await blob(c, "image/jpeg", 0.97));
              await img.decode();
              const encoded = document.createElement("canvas");
              encoded.width = c.width;
              encoded.height = c.height;
              encoded.getContext("2d").drawImage(img, 0, 0);
              qr.push(...(await verifyQR(encoded, pages[i])));
            }
          }
          if (
            viewId !== openedId ||
            renderVersion !== revision ||
            !$("#export-status")
          )
            return;
          const preview = await dataURL(await blob(canvases[0]));
          if (
            viewId !== openedId ||
            renderVersion !== revision ||
            !$("#export-status")
          )
            return;
          file = preparedFile;
          $("#export-preview").innerHTML =
            `<img src="${preview}" alt="Rendered invitation proof">`;
          $("#export-checks").innerHTML = [
            ...warnings,
            ...qr.map(
              (r) =>
                `${r.label}: ${r.ok ? "scan verified in this output" : "could not be read — increase its size or remove overlapping elements"}.${r.modulePixels ? " " + r.modulePixels.toFixed(1) + " pixels per module." + (r.modulePixels < 3 ? " Increase its size for a more readable result." : "") : ""}`,
            ),
          ]
            .map((w) => `<li>${ui.esc(w)}</li>`)
            .join("");
          $("#export-status").textContent =
            `${format.toUpperCase()} ready · ${(file.size / 1024).toFixed(0)} KB · ${pages.length} page${pages.length === 1 ? "" : "s"}. ${qr.some((r) => !r.ok) ? "Fix the QR code before downloading." : ""}`;
          update();
        } catch (e) {
          if (
            viewId !== openedId ||
            renderVersion !== revision ||
            !$("#export-status")
          )
            return;
          file = null;
          $("#export-status").textContent =
            `Could not prepare the proof: ${e.message} Your editable draft is unchanged.`;
          notify($("#export-status").textContent);
        } finally {
          prepare.disabled = false;
        }
      };
      function update() {
        const ready =
          !!file && $("#proof-confirm").checked && !qr.some((r) => !r.ok);
        $("#save-export").disabled = !ready;
        $("#share-export").disabled = !ready;
      }
      $("#proof-confirm").onchange = update;
      const filename = () =>
        `${(d.name || "Vizha invitation").replace(/[^\w -]/g, "")}-proof.${$("#export-format").value === "jpeg" ? "jpg" : $("#export-format").value}`;
      $("#save-export").onclick = () => {
        if (file) {
          ui.download(file, filename());
          $("#export-status").textContent =
            "Download started. Open the file to review it before sharing.";
        }
      };
      $("#share-export").onclick = async () => {
        if (!file) return;
        const f = new File([file], filename(), {
          type: file.type,
        });
        try {
          if (
            navigator.canShare?.({
              files: [f],
            })
          )
            await navigator.share({
              files: [f],
              title: "Our invitation",
            });
          else {
            ui.download(file, filename());
            $("#export-status").textContent =
              "Sharing is unavailable here. The proof was downloaded for you to attach.";
          }
        } catch (e) {
          if (e.name !== "AbortError") {
            $("#export-status").textContent =
              "Sharing failed. Use Download proof instead.";
            notify($("#export-status").textContent);
          }
        }
      };
    }
    return {
      canvas,
      verifyQR,
      pdf,
      open,
    };
  })();
}
