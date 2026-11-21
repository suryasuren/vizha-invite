import { loadCatalogue } from "../storefront/catalogue-client.js";
import { createDocumentModel } from "./controller/studio-document-model.js";
import { readDraftSnapshot } from "./controller/studio-drafts.js";

let controller;
function loadController() {
  controller ||= import("./initialize.js").catch((error) => {
    controller = null;
    throw error;
  });
  return controller;
}

function artworkPainted(wrap, scope, capMs = 1200) {
  const images = [...wrap.querySelectorAll("img")].filter(
    (image) => !image.complete,
  );
  if (!images.length) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      requestAnimationFrame(() => setTimeout(resolve, 0));
    };
    const timer = setTimeout(finish, capMs);
    scope.onDispose(finish);
    let remaining = images.length;
    for (const image of images) {
      const settle = () => --remaining || finish();
      image.addEventListener("load", settle, { once: true });
      image.addEventListener("error", settle, { once: true });
    }
  });
}

export async function initialize(scope) {
  const params = new URLSearchParams(location.search);
  const design = Number(params.get("design") || "1101");
  const catalogue =
    Number.isSafeInteger(design) && design > 0 && design <= 2147483647
      ? await loadCatalogue(scope, design)
      : { products: [], featuredIds: [], homeFeaturedIds: [] };
  if (scope.disposed) return;
  const wrap = scope.querySelector("#canvas-wrap");
  let previewing = false;
  const clearPreview = () => {
    if (!previewing) return;
    wrap.replaceChildren();
    wrap.style.removeProperty("width");
    wrap.style.removeProperty("height");
    wrap.inert = false;
    previewing = false;
  };
  scope.onDispose(clearPreview);
  if (!params.has("edit") && !params.has("project")) {
    const product = catalogue.products.find(
      (item) => String(item.id) === (params.get("design") || "1101"),
    );
    let language = ["ta", "te", "kn", "ml", "hi", "en"].includes(
      params.get("language"),
    )
      ? params.get("language")
      : "ta";
    if (product?.languages?.length && !product.languages.includes(language))
      language = product.languages[0];
    const model = createDocumentModel();
    const draft = readDraftSnapshot(design, language, model.validate);
    const doc = !product
      ? null
      : draft.state === "valid"
        ? draft.document
        : draft.state === "missing" && product?.template
          ? model.validate(product.templateDocument)
          : null;
    if (doc && wrap) {
      // Corrupt or inaccessible drafts are left to the full recovery controller.
      // Text and QR content wait for wording, fonts and account ownership checks.
      const artwork = {
        ...doc,
        layers: doc.layers
          .filter(
            (layer) => layer.type === "image" && !layer.qr && !layer.hidden,
          )
          .slice(0, 1),
      };
      if (artwork.layers.length) {
        const stage = scope.querySelector("#stage");
        const zoom = Math.max(
          0.2,
          Math.min(
            (stage.clientWidth - 64) / doc.width,
            (stage.clientHeight - 48) / doc.height,
            1.2,
          ),
        );
        const tree = document.createElement("template");
        tree.innerHTML = model.markup(artwork, true, { displayScale: zoom });
        const card = tree.content.firstElementChild;
        card.style.width = `${doc.width}px`;
        card.style.transform = `scale(${zoom})`;
        card.style.setProperty("--studio-scale", String(zoom));
        wrap.style.width = `${doc.width * zoom}px`;
        wrap.style.height = `${doc.height * zoom}px`;
        wrap.inert = true;
        wrap.replaceChildren(tree.content);
        previewing = true;
      }
    }
  }
  // The editor controller is large. Let the instant preview artwork (the main
  // content) download and paint first, then load the editor right after it.
  if (previewing) await artworkPainted(wrap, scope);
  if (scope.disposed) return;
  const pendingController = loadController();
  try {
    const editor = await pendingController;
    if (scope.disposed) return;
    await editor.initialize(scope, catalogue);
    if (!scope.disposed) {
      previewing = false;
      if (wrap) wrap.inert = false;
    }
  } catch (error) {
    clearPreview();
    throw error;
  }
}
