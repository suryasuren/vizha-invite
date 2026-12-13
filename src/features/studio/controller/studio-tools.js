import { notify } from "@/lib/notifications";
import initializePhotos from "./studio-photos.js";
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
    const photos = initializePhotos(scope, services, api, esc);
    let qrTarget = null,
      generated = null;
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
    return {
      replacePhoto: photos.replacePhoto,
      openQR,
      onDocumentChange() {
        qrTarget = null;
        $("#qr-kind").value = "link";
        contentFields();
        for (const key of ["body", "frame", "ball"])
          $(`#qr-${key}`).value = "square";
        $("#qr-colour").value = "#681f35";
        $("#qr-new").hidden = true;
        invalidate();
        photos.onDocumentChange();
      },
      onTabChange: photos.onTabChange,
    };
  };
}
