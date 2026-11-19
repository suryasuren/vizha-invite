import { readUploadGallery } from "../upload-gallery.js";
import { createPhotoAccount, photoDigest } from "../photo-account.js";
import { observeSessionChanges } from "../../../lib/browser/session-sync.js";
import { notify } from "@/lib/notifications";
export default function initializePhotos(scope, services, api, esc) {
  const $ = (selector) => scope.querySelector(selector);
  const galleryKey = "vizha-studio-uploads-v2";
  const photoOwner = services.cart.userId;
  const accountPhotos = photoOwner ? createPhotoAccount(scope) : null;
  const defaultUploadStatus = accountPhotos
    ? "New photos are saved privately to your account."
    : "Your photos stay in this browser.";
  let uploads = [],
    replaceTarget = null,
    uploadBusy = false;
  try {
    uploads = accountPhotos
      ? []
      : readUploadGallery(
          localStorage.getItem(galleryKey) ||
            localStorage.getItem("vizha-studio-uploads-v1"),
        );
  } catch {}
  function saveGallery() {
    if (accountPhotos) return true;
    try {
      const raw = JSON.stringify(
        uploads.map((photo) =>
          photo.originalAsset
            ? { ...photo, src: null, localOriginal: true }
            : photo,
        ),
      );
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
          .filter(
            ({ p }) =>
              p.src &&
              (p.name + " " + (p.collection || ""))
                .toLowerCase()
                .includes($("#upload-search").value.toLowerCase()),
          )
          .map(
            ({ p, i }) =>
              `<div class="upload-tile"><button type="button" data-use-photo="${i}" aria-label="${replaceTarget ? "Replace selected photo with" : "Add"} ${esc(p.name)}"><img src="${esc(p.src)}" alt="${esc(p.name)}"><span>${esc(p.name)}</span></button><button type="button" class="remove-upload" data-remove-photo="${i}" aria-label="Remove ${esc(p.name)} from uploads">×</button><button type="button" class="rename-upload" data-rename-photo="${i}">Rename / organise</button></div>`,
          )
          .join("")
      : '<div class="uploads-empty">Your photos will appear here.<br>Upload one to get started.</div>';
    if (!$("#upload-gallery").children.length)
      $("#upload-gallery").innerHTML =
        '<p class="muted">No photos match this search.</p>';
  }
  function placePhoto(p) {
    if (p.pending) {
      $("#upload-status").textContent =
        `Select ${p.name} again to resume its private upload.`;
      $("#image-upload").click();
      return false;
    }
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
  async function previewPhoto(file, originalAsset) {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas
        .getContext("2d")
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return {
        originalAsset,
        name: file.name.slice(0, 70),
        src: canvas.toDataURL("image/webp", 0.88),
        w: canvas.width,
        h: canvas.height,
      };
    } finally {
      bitmap.close();
    }
  }
  async function restoreAccountPhotos() {
    if (!accountPhotos) return;
    uploadBusy = true;
    $("#upload-photo").disabled = true;
    $("#upload-status").textContent = "Opening your private photos…";
    try {
      const result = await accountPhotos.list();
      if (result.userId !== photoOwner)
        throw Error("Your account changed. Reopen the editor.");
      for (const remote of result.uploads) {
        if (scope.disposed) return;
        let photo;
        if (remote.state === "pending") {
          photo = {
            src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
            w: 1,
            h: 1,
            pending: true,
          };
        } else {
          const id = `photo-${remote.id}`;
          const cached = await services.VizhaEditor.db(
            "get",
            id,
            "assets",
          ).catch(() => null);
          let file = cached?.owner === photoOwner ? cached.file : null;
          if (
            !(file instanceof Blob) ||
            file.size !== remote.bytes ||
            (await photoDigest(await file.arrayBuffer())) !== remote.sha256
          )
            file = await accountPhotos.download(remote);
          file = new File([file], remote.name, { type: remote.mimeType });
          await services.VizhaEditor.db(
            "put",
            { id, owner: photoOwner, name: remote.name, file },
            "assets",
          ).catch(() => {});
          photo = await previewPhoto(file, id);
        }
        if (scope.disposed) return;
        uploads.push({
          ...photo,
          remoteId: remote.id,
          name: remote.name,
          collection: remote.collection,
        });
        renderGallery();
      }
      $("#upload-status").textContent = uploads.some((photo) => photo.pending)
        ? "Select an unfinished photo's original file again to resume. Completed photos are saved privately to your account."
        : defaultUploadStatus;
    } catch {
      if (!scope.disposed)
        $("#upload-status").textContent =
          "Your account photos could not be loaded. You can select an original file again to resume saving it.";
    } finally {
      if (!scope.disposed) {
        uploadBusy = false;
        $("#upload-photo").disabled = false;
      }
    }
  }
  async function restoreGuestPhotos() {
    if (accountPhotos || !uploads.some((photo) => !photo.src)) return;
    uploadBusy = true;
    $("#upload-photo").disabled = true;
    try {
      for (const photo of uploads) {
        if (scope.disposed) return;
        if (photo.src) continue;
        const saved = await services.VizhaEditor.db(
          "get",
          photo.originalAsset,
          "assets",
        ).catch(() => null);
        const file = saved?.file;
        if (
          saved?.owner !== undefined ||
          !(file instanceof Blob) ||
          !file.size ||
          file.size > 5242880 ||
          !["image/png", "image/jpeg", "image/webp"].includes(file.type)
        )
          continue;
        try {
          const preview = await previewPhoto(
            new File([file], photo.name, { type: file.type }),
            photo.originalAsset,
          );
          if (scope.disposed) return;
          Object.assign(photo, preview);
        } catch {
          /* Keep inaccessible browser files out of the gallery. */
        }
      }
      uploads = uploads.filter((photo) => photo.src);
      renderGallery();
    } finally {
      if (!scope.disposed) {
        uploadBusy = false;
        $("#upload-photo").disabled = false;
      }
    }
  }
  async function upload(file) {
    if (!api.getDoc() || !file || uploadBusy) return;
    const uploadDocument = api.getDoc();
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      !file.size ||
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
      const photo = await previewPhoto(file, null);
      let originalAsset = null;
      try {
        originalAsset = "photo-" + crypto.randomUUID();
        await services.VizhaEditor.db(
          "put",
          {
            id: originalAsset,
            name: file.name,
            file,
            ...(photoOwner ? { owner: photoOwner } : {}),
          },
          "assets",
        );
      } catch {
        originalAsset = null;
      }
      photo.originalAsset = originalAsset;
      let accountSaved = false;
      if (accountPhotos) {
        try {
          const remote = await accountPhotos.upload(file, (progress) => {
            photo.remoteId = progress.id;
            if (!scope.disposed)
              $("#upload-status").textContent =
                `Saving privately to your account: ${progress.percent}%`;
          });
          photo.remoteId = remote.id;
          photo.name = remote.name;
          photo.collection = remote.collection;
          accountSaved = true;
        } catch {
          if (scope.disposed) return;
        }
      }
      if (scope.disposed) return;
      if (api.getDoc() !== uploadDocument) {
        $("#upload-status").textContent =
          "The invitation language changed during upload. Please upload the photo again in the language you want.";
        notify($("#upload-status").textContent);
        return;
      }
      const existing = uploads.findIndex(
        (p) =>
          (photo.remoteId && p.remoteId === photo.remoteId) ||
          (accountPhotos && p.pendingSave && p.src === photo.src),
      );
      const previous = uploads[existing];
      if (previous?.pendingSave && !replaceTarget) {
        if (originalAsset)
          await services.VizhaEditor.db(
            "delete",
            originalAsset,
            "assets",
          ).catch(() => {});
        photo.originalAsset = previous.originalAsset;
      } else if (!placePhoto(photo)) return;
      photo.pendingSave = Boolean(accountPhotos && !accountSaved);
      if (existing >= 0) uploads.splice(existing, 1);
      if (!accountPhotos && uploads.some((p) => p.src === photo.src)) {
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
        ? accountPhotos
          ? accountSaved
            ? "Photo added and saved privately to your account: 100%."
            : "Photo added on this device. Account saving is unfinished; select the same file again to resume."
          : "Photo added. " +
            (originalAsset ? "Original file saved on this device. " : "") +
            "Canvas copy is optimised to 1200 px; reuse it from Your uploads."
        : "Added to your invitation. This photo library could not be saved; check the draft save status above.";
      if (!saved) notify($("#upload-status").textContent);
    } catch {
      if (scope.disposed) return;
      $("#upload-status").textContent =
        "This image could not be opened. Try a different PNG, JPG or WebP.";
      notify($("#upload-status").textContent);
    } finally {
      if (!scope.disposed) {
        uploadBusy = false;
        $("#upload-photo").disabled = false;
      }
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
  scope.listen($("#upload-gallery"), "click", async (event) => {
    const b = event.target.closest("button");
    if (!b) return;
    if (b.dataset.renamePhoto !== undefined) {
      const p = uploads[Number(b.dataset.renamePhoto)];
      services.VizhaEditor.dialog(
        "Organise your upload",
        `<label class="tool-field">Photo name<input id="upload-new-name" value="${esc(p.name)}" maxlength="70"></label><label class="tool-field">Collection (optional)<input id="upload-collection" value="${esc(p.collection || "")}" maxlength="40"></label><button type="button" id="save-upload-name" class="primary">Save name</button>`,
      );
      $("#save-upload-name").onclick = async () => {
        const old = {
          ...p,
        };
        p.name = $("#upload-new-name").value.trim() || p.name;
        p.collection = $("#upload-collection").value.trim();
        if (accountPhotos && p.remoteId) {
          try {
            await accountPhotos.label(p.remoteId, {
              name: p.name,
              collection: p.collection,
            });
          } catch {
            Object.assign(p, old);
            api.message(
              "The photo name could not be saved. Try again.",
              "error",
            );
            return;
          }
        }
        if (!saveGallery()) {
          Object.assign(p, old);
          api.message("The upload name could not be saved.", "error");
          return;
        }
        renderGallery();
        $("#studio-dialog").close();
      };
    }
    if (b.dataset.usePhoto !== undefined) {
      const photo = uploads[Number(b.dataset.usePhoto)];
      if (photo) placePhoto(photo);
    }
    if (b.dataset.removePhoto !== undefined) {
      const selected = uploads[Number(b.dataset.removePhoto)];
      if (!selected) return;
      if (accountPhotos && selected.remoteId) {
        b.disabled = true;
        try {
          await accountPhotos.remove(selected.remoteId);
        } catch {
          b.disabled = false;
          $("#upload-status").textContent =
            "Photo removal is unfinished. Try removing it again.";
          return;
        }
        if (scope.disposed) return;
      }
      const old = uploads.slice();
      const index = uploads.indexOf(selected);
      if (index < 0) return;
      uploads.splice(index, 1);
      if (!saveGallery()) {
        uploads = old;
        $("#upload-status").textContent =
          "The library change could not be saved. Your photos have been kept.";
        notify($("#upload-status").textContent);
      } else
        $("#upload-status").textContent = accountPhotos
          ? "Removed from your account library. Photos already on the invitation are unchanged."
          : "Removed from uploads. Photos on the invitation are unchanged.";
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
  renderGallery();
  $("#upload-status").textContent = defaultUploadStatus;
  void restoreAccountPhotos();
  void restoreGuestPhotos();
  if (accountPhotos)
    observeSessionChanges(scope, () => {
      accountPhotos.close();
      uploads = [];
      renderGallery();
      scope.navigate("/account/", true);
    });
  return {
    replacePhoto,
    onDocumentChange() {
      replaceTarget = null;
      renderGallery();
      $("#upload-status").textContent = defaultUploadStatus;
    },
    onTabChange(tab) {
      if (tab !== "photos") {
        replaceTarget = null;
        renderGallery();
      }
    },
  };
}
