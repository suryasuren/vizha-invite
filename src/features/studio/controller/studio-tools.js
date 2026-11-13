import { notify } from "@/lib/notifications";
export default function initialize(scope, services) {
  services.VizhaStudioTools = function (api) {
    const $ = (s) => scope.querySelector(s),
      esc = (s) =>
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
    const galleryKey = "vizha-studio-uploads-v1";
    let uploads = [],
      replaceTarget = null,
      qrTarget = null,
      generated = null,
      uploadBusy = false;
    try {
      const saved = JSON.parse(localStorage.getItem(galleryKey));
      if (Array.isArray(saved))
        uploads = saved
          .filter(
            (p) =>
              p &&
              /^data:image\/(png|jpeg|webp);base64,/.test(p.src) &&
              Number.isFinite(p.w) &&
              p.w > 0 &&
              Number.isFinite(p.h) &&
              p.h > 0,
          )
          .slice(0, 12);
    } catch {}
    function saveGallery() {
      try {
        const raw = JSON.stringify(uploads);
        if (raw.length > 1500000) return false;
        localStorage.setItem(galleryKey, raw);
        return true;
      } catch {
        return false;
      }
    }
    $("#upload-gallery").insertAdjacentHTML(
      "beforebegin",
      '<label class="tool-field" for="upload-search">Find an upload<input type="search" id="upload-search" placeholder="Name or collection"></label>',
    );
    scope.listen($("#upload-search"), "input", renderGallery);
    function renderGallery() {
      $("#cancel-photo-replace").hidden = !replaceTarget;
      $("#upload-count").textContent =
        `${uploads.length} photo${uploads.length === 1 ? "" : "s"}`;
      $("#upload-gallery").innerHTML = uploads.length
        ? uploads
            .map((p, i) => ({
              p,
              i,
            }))
            .filter(({ p }) =>
              (p.name + " " + (p.collection || ""))
                .toLowerCase()
                .includes($("#upload-search").value.toLowerCase()),
            )
            .map(
              ({ p, i }) =>
                `<div class="upload-tile"><button type="button" data-use-photo="${i}" aria-label="${replaceTarget ? "Replace selected photo with" : "Add"} ${esc(p.name)}"><img src="${p.src}" alt="${esc(p.name)}"><span>${esc(p.name)}</span></button><button type="button" class="remove-upload" data-remove-photo="${i}" aria-label="Remove ${esc(p.name)} from uploads">×</button><button type="button" class="rename-upload" data-rename-photo="${i}">Rename / organise</button></div>`,
            )
            .join("")
        : '<div class="uploads-empty">Your photos will appear here.<br>Upload one to get started.</div>';
      if (!$("#upload-gallery").children.length)
        $("#upload-gallery").innerHTML =
          '<p class="muted">No photos match this search.</p>';
    }
    function placePhoto(p) {
      const doc = api.getDoc();
      if (!doc) return false;
      if (replaceTarget) {
        const target = doc.layers.find((l) => l.id === replaceTarget);
        if (!target || target.locked || !target.photo) {
          replaceTarget = null;
          api.message("Select an unlocked photo to replace.");
          return false;
        }
        api.record();
        Object.assign(target, {
          src: p.src,
          label: p.name,
          photo: true,
          originalAsset: p.originalAsset || null,
          sourceWidth: p.w,
          sourceHeight: p.h,
          cropX: 50,
          cropY: 50,
          cropZoom: 1,
        });
        api.refresh();
        api.changed();
        replaceTarget = null;
        $("#upload-status").textContent =
          "Photo replaced. Its position and frame are kept.";
        renderGallery();
        return true;
      }
      const scale = Math.min(260 / p.w, 320 / p.h),
        w = p.w * scale,
        h = p.h * scale;
      return api.addLayer({
        type: "image",
        label: p.name,
        src: p.src,
        photo: true,
        originalAsset: p.originalAsset || null,
        sourceWidth: p.w,
        sourceHeight: p.h,
        photoFrame: "original",
        photoFit: "cover",
        aspectLocked: true,
        x: (doc.width - w) / 2,
        y: (doc.height - h) / 2,
        w,
        h,
      });
    }
    async function upload(file) {
      if (!api.getDoc() || !file || uploadBusy) return;
      const uploadDocument = api.getDoc();
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        file.size > 5 * 1024 * 1024
      ) {
        $("#upload-status").textContent =
          "Choose a PNG, JPG or WebP smaller than 5 MB.";
        notify($("#upload-status").textContent);
        return;
      }
      uploadBusy = true;
      $("#upload-photo").disabled = true;
      $("#upload-status").textContent = "Preparing your photo…";
      try {
        const bitmap = await createImageBitmap(file),
          scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(bitmap.width * scale));
        c.height = Math.max(1, Math.round(bitmap.height * scale));
        c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
        bitmap.close();
        let originalAsset = null;
        try {
          originalAsset = "photo-" + crypto.randomUUID();
          await services.VizhaEditor.db(
            "put",
            {
              id: originalAsset,
              name: file.name,
              file,
            },
            "assets",
          );
        } catch {
          originalAsset = null;
        }
        const photo = {
          originalAsset,
          name: file.name.slice(0, 70),
          src: c.toDataURL("image/webp", 0.88),
          w: c.width,
          h: c.height,
        };
        if (api.getDoc() !== uploadDocument) {
          $("#upload-status").textContent =
            "The invitation language changed during upload. Please upload the photo again in the language you want.";
          notify($("#upload-status").textContent);
          return;
        }
        if (!placePhoto(photo)) return;
        if (uploads.some((p) => p.src === photo.src)) {
          $("#upload-status").textContent = "Photo added to your invitation.";
          return;
        }
        if (uploads.length >= 12) {
          $("#upload-status").textContent =
            "Added to your invitation. Your library has 12 photos; remove one before saving another here.";
          return;
        }
        uploads.unshift(photo);
        const saved = saveGallery();
        renderGallery();
        $("#upload-status").textContent = saved
          ? "Photo added. " +
            (originalAsset ? "Original file saved on this device. " : "") +
            "Canvas copy is optimised to 1200 px; reuse it from Your uploads."
          : "Added to your invitation. This photo library could not be saved; check the draft save status above.";
        if (!saved) notify($("#upload-status").textContent);
      } catch {
        $("#upload-status").textContent =
          "This image could not be opened. Try a different PNG, JPG or WebP.";
        notify($("#upload-status").textContent);
      } finally {
        uploadBusy = false;
        $("#upload-photo").disabled = false;
      }
    }
    scope.listen($("#upload-photo"), "click", () => $("#image-upload").click());
    scope.listen($("#image-upload"), "change", (event) => {
      const file = event.target.files[0];
      event.target.value = "";
      upload(file);
    });
    for (const name of ["dragenter", "dragover"])
      scope.listen($("#upload-photo"), name, (event) => {
        event.preventDefault();
        event.currentTarget.classList.add("is-dragging");
      });
    scope.listen($("#upload-photo"), "dragleave", (event) =>
      event.currentTarget.classList.remove("is-dragging"),
    );
    scope.listen($("#upload-photo"), "drop", (event) => {
      event.preventDefault();
      event.currentTarget.classList.remove("is-dragging");
      upload(event.dataTransfer.files[0]);
    });
    scope.listen($("#upload-gallery"), "click", (event) => {
      const b = event.target.closest("button");
      if (!b) return;
      if (b.dataset.renamePhoto !== undefined) {
        const p = uploads[Number(b.dataset.renamePhoto)];
        services.VizhaEditor.dialog(
          "Organise your upload",
          `<label class="tool-field">Photo name<input id="upload-new-name" value="${esc(p.name)}" maxlength="70"></label><label class="tool-field">Collection (optional)<input id="upload-collection" value="${esc(p.collection || "")}" maxlength="40"></label><button type="button" id="save-upload-name" class="primary">Save name</button>`,
        );
        $("#save-upload-name").onclick = () => {
          const old = {
            ...p,
          };
          p.name = $("#upload-new-name").value.trim() || p.name;
          p.collection = $("#upload-collection").value.trim();
          if (!saveGallery()) {
            Object.assign(p, old);
            api.message("The upload name could not be saved.", "error");
            return;
          }
          renderGallery();
          $("#studio-dialog").close();
        };
      }
      if (b.dataset.placePhoto !== undefined)
        placePhoto(uploads[Number(b.dataset.placePhoto)]);
      if (b.dataset.removePhoto !== undefined) {
        const old = uploads.slice(),
          index = Number(b.dataset.removePhoto);
        uploads.splice(index, 1);
        if (!saveGallery()) {
          uploads = old;
          $("#upload-status").textContent =
            "The library change could not be saved. Your photos have been kept.";
          notify($("#upload-status").textContent);
        } else
          $("#upload-status").textContent =
            "Removed from uploads. Photos on the invitation are unchanged.";
        renderGallery();
      }
    });
    function replacePhoto(layer) {
      replaceTarget = layer.id;
      api.switchTab("photos");
      $("#upload-status").textContent =
        "Choose an upload or a new file to replace the selected photo.";
      renderGallery();
    }
    scope.listen($("#cancel-photo-replace"), "click", () => {
      replaceTarget = null;
      renderGallery();
      $("#upload-status").textContent =
        "Select a photo to add a new copy to the invitation.";
    });
    const field = (key, label, value = "", placeholder = "", type = "text") =>
      `<label class="tool-field" for="qr-${key}">${label}<input id="qr-${key}" name="${key}" type="${type}" value="${esc(value)}" placeholder="${placeholder}" maxlength="${key === "value" ? 700 : 300}" aria-describedby="qr-error"${type === "number" ? ' min="0.01" step="0.01"' : ""}></label>`;
    function contentFields(config = {}) {
      const kind = $("#qr-kind").value;
      const content = {
        link: () =>
          field(
            "value",
            "Website or RSVP link",
            config.value,
            "https://your-website.com/rsvp",
            "url",
          ),
        venue: () =>
          field(
            "value",
            "Venue address or map link",
            config.value,
            "Venue name, Bhavani, Erode",
          ),
        whatsapp: () =>
          field(
            "value",
            "Phone number with country code",
            config.value,
            "+91…",
            "tel",
          ) +
          field(
            "extra",
            "Message (optional)",
            config.extra,
            "We’re happy to celebrate with you!",
          ),
        upi: () =>
          field("value", "UPI ID", config.value, "yourname@bank") +
          field(
            "name",
            "Recipient name",
            config.name,
            "Name shown in the payment app",
          ) +
          field(
            "amount",
            "Amount in INR (optional)",
            config.amount,
            "Guest chooses the amount",
            "number",
          ),
        phone: () =>
          field(
            "value",
            "Phone number with country code",
            config.value,
            "+91…",
            "tel",
          ),
        email: () =>
          field("value", "Email address", config.value, "", "email") +
          field("extra", "Subject (optional)", config.extra),
        contact: () =>
          field("name", "Full name", config.name) +
          field(
            "value",
            "Phone number with country code",
            config.value,
            "+91…",
            "tel",
          ) +
          field("extra", "Email (optional)", config.extra, "", "email"),
        calendar: () =>
          field("name", "Event title", config.name) +
          field(
            "value",
            "Start (your device’s local time)",
            config.value,
            "",
            "datetime-local",
          ) +
          field(
            "extra",
            "End (your device’s local time)",
            config.extra,
            "",
            "datetime-local",
          ),
        text: () =>
          `<label class="tool-field" for="qr-value">Your message<textarea id="qr-value" name="value" rows="3" maxlength="700" aria-describedby="qr-error" placeholder="A short note for your guests">${esc(config.value || "")}</textarea></label>`,
      };
      $("#qr-content-fields").innerHTML = content[kind]();
    }
    function invalidate() {
      scope
        .querySelectorAll("#qr-form [aria-invalid]")
        .forEach((n) => n.removeAttribute("aria-invalid"));
      generated = null;
      $("#qr-preview").hidden = true;
      $("#qr-insert").hidden = true;
      $("#qr-error").hidden = true;
      $("#qr-generate").textContent = "Generate QR preview";
    }
    scope.listen($("#qr-kind"), "change", () => {
      contentFields();
      invalidate();
    });
    scope.listen($("#qr-form"), "input", invalidate);
    scope.listen($("#qr-form"), "submit", (event) => {
      event.preventDefault();
      if (!api.getDoc()) return;
      try {
        generated = services.VizhaQR.generate(
          Object.fromEntries(new FormData(event.currentTarget)),
        );
        $("#qr-error").hidden = true;
        $("#qr-preview").innerHTML =
          `<img src="${generated.src}" alt="Generated QR preview"><span>Scan to check your ${esc(generated.config.kind === "text" ? "message" : generated.config.kind === "upi" ? "payment details" : "destination")}.</span>`;
        $("#qr-preview").hidden = false;
        $("#qr-insert").hidden = false;
        $("#qr-insert").textContent = qrTarget
          ? "Update selected QR code"
          : "Add to invitation +";
        $("#qr-generate").textContent = "Regenerate preview";
      } catch (error) {
        invalidate();
        $("#qr-error").textContent = error.message;
        notify(error.message);
        $("#qr-error").hidden = false;
        const invalid = /colour/i.test(error.message)
          ? "#qr-colour"
          : /name/i.test(error.message)
            ? "#qr-name"
            : /amount/i.test(error.message)
              ? "#qr-amount"
              : /end time/i.test(error.message)
                ? "#qr-extra"
                : "#qr-value";
        const field = $(invalid);
        field?.setAttribute("aria-invalid", "true");
        field?.setAttribute("aria-describedby", "qr-error");
        field?.focus();
      }
    });
    scope.listen($("#qr-insert"), "click", () => {
      if (!generated) return;
      const doc = api.getDoc(),
        label = {
          link: "Website QR",
          venue: "Venue QR",
          whatsapp: "WhatsApp QR",
          upi: "UPI payment QR",
          text: "Message QR",
          phone: "Phone QR",
          email: "Email QR",
          contact: "Contact QR",
          calendar: "Calendar QR",
        }[generated.config.kind];
      if (qrTarget) {
        const l = doc.layers.find((l) => l.id === qrTarget);
        if (!l || l.locked || !l.qr) {
          api.message("Select an unlocked QR layer before updating.");
          return;
        }
        api.record();
        Object.assign(l, {
          src: generated.src,
          qr: generated.config,
          label,
        });
        api.refresh();
        api.changed();
      } else {
        const size = Math.max(190, Math.min(280, (generated.modules + 8) * 4));
        let position = {
            x: (doc.width - size) / 2,
            y: (doc.height - size) / 2,
          },
          best = Infinity;
        for (let y = 16; y <= doc.height - size - 16; y += 24)
          for (let x = 16; x <= doc.width - size - 16; x += 24) {
            let score = 0;
            for (const l of doc.layers.filter(
              (l) => !l.hidden && (l.type === "text" || l.photo || l.qr),
            )) {
              const area =
                Math.max(0, Math.min(x + size, l.x + l.w) - Math.max(x, l.x)) *
                Math.max(0, Math.min(y + size, l.y + l.h) - Math.max(y, l.y));
              score += area;
            }
            score += (doc.height - y) * 0.001;
            if (score < best) {
              best = score;
              position = {
                x,
                y,
              };
            }
          }
        const added = api.addLayer({
          type: "image",
          label,
          src: generated.src,
          qr: generated.config,
          aspectLocked: true,
          w: size,
          h: size,
          x: position.x,
          y: position.y,
          opacity: 1,
        });
        if (!added) return;
        qrTarget = added.id;
      }
      $("#qr-new").hidden = false;
      $("#qr-insert").textContent = "Update selected QR code";
      api.message(
        "QR code added to the design. Scan the invitation preview to check it.",
      );
    });
    function openQR(layer) {
      qrTarget = layer?.id || null;
      const c = services.VizhaQR.normalize(layer?.qr);
      $("#qr-kind").value = c.kind;
      contentFields(c);
      for (const key of ["body", "frame", "ball"])
        $(`#qr-${key}`).value = c[key];
      $("#qr-colour").value = c.color;
      invalidate();
      $("#qr-new").hidden = !qrTarget;
      api.switchTab("qr");
      $("#qr-value").focus({
        preventScroll: true,
      });
    }
    scope.listen($("#qr-new"), "click", () => openQR(null));
    contentFields();
    renderGallery();
    return {
      replacePhoto,
      openQR,
      onDocumentChange() {
        replaceTarget = null;
        qrTarget = null;
        $("#qr-kind").value = "link";
        contentFields();
        for (const key of ["body", "frame", "ball"])
          $(`#qr-${key}`).value = "square";
        $("#qr-colour").value = "#681f35";
        $("#qr-new").hidden = true;
        invalidate();
        renderGallery();
        $("#upload-status").textContent = "Your photos stay in this browser.";
      },
      onTabChange(tab) {
        if (tab !== "photos") {
          replaceTarget = null;
          renderGallery();
        }
      },
    };
  };
}
