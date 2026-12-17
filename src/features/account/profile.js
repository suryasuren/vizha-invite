import { requestJSON } from "../../lib/browser/http.js";
import { notify } from "@/lib/notifications";

export function initializeProfile(scope) {
  const $ = (selector) => scope.querySelector(selector);
  const form = $("#account-profile-form");
  const file = $("#profile-photo");
  const status = $("#profile-status");
  const save = $("#profile-save");
  const dialog = $("#profile-dialog");
  const edit = $("#profile-edit");
  scope.listen(edit, "click", () => {
    dialog.showModal();
    $("#profile-name").focus();
  });
  scope.listen($("#profile-close"), "click", () => dialog.close());
  scope.listen(dialog, "cancel", (event) => {
    if (saving) event.preventDefault();
  });
  let photo;
  let processing = false;
  let saving = false;
  let photoRequest = 0;
  function showPhoto(value) {
    scope.querySelectorAll("[data-avatar-image]").forEach((image) => {
      image.hidden = !value;
      if (value) image.src = value;
      else image.removeAttribute("src");
    });
    $("#profile-photo-remove").hidden = !value;
  }
  function feedback(message, error = false) {
    status.textContent = message;
    status.classList.toggle("is-error", error);
    if (error) notify(message);
  }
  scope.listen($("#profile-photo-choose"), "click", () => file.click());
  scope.listen($("#profile-photo-remove"), "click", () => {
    photoRequest++;
    photo = null;
    file.value = "";
    showPhoto(null);
    feedback("Photo removed. Save changes to update your profile.");
  });
  scope.listen(file, "change", async () => {
    const selected = file.files?.[0];
    if (!selected) return;
    const request = ++photoRequest;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(selected.type) ||
      selected.size > 5 * 1024 * 1024
    ) {
      feedback("Choose a JPG, PNG or WebP photo smaller than 5 MB.", true);
      file.value = "";
      return;
    }
    processing = true;
    save.disabled = true;
    let bitmap;
    try {
      bitmap = await createImageBitmap(selected);
      if (scope.disposed || request !== photoRequest) return;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 384;
      const context = canvas.getContext("2d");
      const edge = Math.min(bitmap.width, bitmap.height);
      context.fillStyle = "#faf7f2";
      context.fillRect(0, 0, 384, 384);
      context.drawImage(
        bitmap,
        (bitmap.width - edge) / 2,
        (bitmap.height - edge) / 2,
        edge,
        edge,
        0,
        0,
        384,
        384,
      );
      photo = canvas.toDataURL("image/jpeg", 0.88);
      showPhoto(photo);
      feedback("Looking good. Save changes to keep your new photo.");
    } catch {
      if (!scope.disposed)
        feedback(
          "This photo could not be opened. Please choose another image.",
          true,
        );
    } finally {
      bitmap?.close();
      processing = false;
      if (!scope.disposed) save.disabled = saving;
    }
  });
  scope.listen(form, "input", () => {
    form
      .querySelectorAll('[aria-invalid="true"]')
      .forEach((input) => input.removeAttribute("aria-invalid"));
    status.classList.remove("is-error");
  });
  scope.listen(form, "submit", async (event) => {
    event.preventDefault();
    if (saving || processing) return;
    const values = new FormData(form);
    const data = Object.fromEntries(
      ["name", "mobile", "whatsappMobile", "state"].map((key) => [
        key,
        String(values.get(key) || "").trim(),
      ]),
    );
    const phone = (value) =>
      /^(?:[6-9]\d{9}|\+[1-9]\d{7,14})$/.test(value.replace(/[\s()-]/g, ""));
    const invalid =
      data.name.length < 2 || /[\x00-\x1f<>]/.test(data.name)
        ? "name"
        : !phone(data.mobile)
          ? "mobile"
          : !phone(data.whatsappMobile)
            ? "whatsappMobile"
            : null;
    if (invalid) {
      const field = form.elements.namedItem(invalid);
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", "profile-status");
      field.focus();
      feedback(
        invalid === "name"
          ? "Enter your full name using at least two characters."
          : "Enter a valid mobile number, including the country code if outside India.",
        true,
      );
      return;
    }
    if (photo !== undefined) data.photo = photo;
    saving = true;
    const original = save.innerHTML;
    form.setAttribute("aria-busy", "true");
    const controls = [...form.querySelectorAll("input,select,button")];
    controls.forEach((control) => {
      control.disabled = true;
    });
    $("#profile-close").disabled = true;
    save.textContent = "Saving…";
    try {
      const result = await requestJSON(
        scope,
        "/api/profile/",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
        { message: "Your profile could not be saved. Please try again." },
      );
      if (scope.disposed) return;
      for (const key of ["name", "mobile", "whatsappMobile", "state"])
        form.elements.namedItem(key).value = result.profile[key];
      scope.querySelectorAll("[data-profile-name]").forEach((el) => {
        el.textContent = result.profile.name;
      });
      $("[data-first-name]").textContent = result.profile.name
        .trim()
        .split(/\s+/)[0];
      $("[data-profile-mobile]").textContent = result.profile.mobile.replace(
        /^(\+91)(\d{10})$/,
        "$1 $2",
      );
      $("[data-profile-state]").textContent = result.profile.state;
      const initials = result.profile.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => Array.from(word)[0])
        .join("")
        .toUpperCase();
      scope.querySelectorAll("[data-avatar-initials]").forEach((el) => {
        el.textContent = initials;
      });
      if (Object.hasOwn(result.profile, "photo"))
        showPhoto(result.profile.photo);
      photo = undefined;
      feedback("Your profile has been updated.");
      dialog.close();
      notify("Profile saved.", "success");
    } catch (error) {
      if (!scope.disposed) {
        if (error.status === 401) scope.navigate("/login/?next=/account/");
        else feedback(error.message, true);
      }
    } finally {
      saving = false;
      if (!scope.disposed) {
        form.removeAttribute("aria-busy");
        controls.forEach((control) => {
          control.disabled = false;
        });
        $("#profile-close").disabled = false;
        save.innerHTML = original;
      }
    }
  });
}
