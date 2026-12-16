import { ensureTemplate, cancelTemplateLoad } from "./catalogue-client";
import { featuredLanguage } from "./featured-language";
import { importedDocument } from "../personalization/imported-template";

import {
  coupleDesign,
  coupleWording,
  designsInLanguage,
  featuredOrder,
} from "./featured-designs";
export function initializeFeaturedPreviews(
  scope,
  services,
  { icon, refresh, siteLanguage },
) {
  const section = scope.querySelector(".fs-section");
  const rail = section.querySelector("#featured-rail");
  const toolbar = section.querySelector(".fs-toolbar");
  const tools = document.createElement("div");
  tools.className = "fs-tools";
  tools.lang = "en";
  tools.innerHTML = `<button type="button" class="fs-try" aria-expanded="false" aria-controls="fs-names">${icon("edit")}Try your names</button>`;
  const form = document.createElement("form");
  form.id = "fs-names";
  form.hidden = true;
  form.lang = "en";
  form.autocomplete = "off";
  form.innerHTML = `<label>Groom’s name<input placeholder="Arjun" required maxlength="40" /></label>
    <label>Bride’s name<input placeholder="Meera" required maxlength="40" /></label>
    <button type="submit">Preview names</button><button type="reset">Clear</button>
    <small>Applies to compatible wedding and engagement designs. Names appear as typed.</small>`;
  const note = document.createElement("p");
  note.className = "fs-note";
  note.lang = "en";
  note.setAttribute("role", "status");
  toolbar.querySelector(".fs-nav").before(tools);
  toolbar.after(form, note);
  section.classList.add("fs-previews");
  const select = featuredLanguage(
    scope,
    tools,
    services.InvitationLocale.labels,
    icon,
    refresh,
  );
  const toggle = tools.querySelector(".fs-try");
  const inputs = [...form.querySelectorAll("input")];
  let names = null,
    observer;
  // Independent request lane so a thumbnail never cancels a full preview.
  const lane = {};
  let generation = 0;
  scope.onDispose(() => {
    generation++;
    observer?.disconnect();
    cancelTemplateLoad(lane);
    tools.remove();
    form.remove();
    note.remove();
    section.classList.remove("fs-previews");
  });
  scope.listen(toggle, "click", () => {
    form.hidden = !form.hidden;
    toggle.setAttribute("aria-expanded", String(!form.hidden));
    if (!form.hidden) inputs[0].focus();
  });
  scope.listen(form, "submit", (e) => {
    e.preventDefault();
    const values = inputs.map((input) => input.value.trim());
    if (values.some((name) => !name)) {
      inputs[values.indexOf("")].focus();
      note.textContent = "Enter both names to preview.";
      return;
    }
    names = values;
    refresh();
  });
  scope.listen(form, "reset", () => {
    names = null;
    refresh();
  });
  function language(p) {
    const chosen = select.value || siteLanguage;
    return p.images?.[chosen] ? chosen : p.language;
  }
  function order(products, occasion) {
    select.updateCounts(products);
    return featuredOrder(designsInLanguage(products, select.value), occasion);
  }
  function update(items) {
    const run = ++generation;
    toggle.disabled = !items.some(coupleDesign);
    if (toggle.disabled) {
      form.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
    }
    observer?.disconnect();
    cancelTemplateLoad(lane);
    note.textContent =
      !items.length && select.value
        ? `No designs available in ${services.InvitationLocale.labels[select.value]} for this occasion. Choose another occasion or All languages.`
        : "";
    rail.querySelectorAll(".fs-live").forEach((el) => el.remove());
    rail
      .querySelectorAll(".fs-artwork")
      .forEach((el) => el.removeAttribute("aria-busy"));
    if (!names || toggle.disabled) return;
    const queue = [];
    let working = false,
      applied = 0,
      failed = 0;
    function status() {
      const message = working
        ? "Preparing your previews…"
        : applied
          ? `Names shown on ${applied} design${applied === 1 ? "" : "s"}.`
          : "No matching name fields in view.";
      note.textContent = [
        message,
        failed ? "Some previews are unavailable. Try Preview names again." : "",
      ]
        .filter(Boolean)
        .join(" ");
    }
    async function processQueue() {
      if (working) return;
      working = true;
      status();
      while (queue.length && run === generation && !scope.disposed) {
        const el = queue.shift();
        const p = items[Number(el.closest(".fs-slide").dataset.index)];
        const art = el.querySelector(".fs-artwork");
        art.setAttribute("aria-busy", "true");
        try {
          const full = await ensureTemplate(scope, p, lane);
          if (scope.disposed || run !== generation) return;
          const draft = coupleWording(full, names);
          if (!draft) continue;
          const doc = services.VizhaStudio.validate(
            importedDocument({ ...draft, language: language(p) }, full),
          );
          const live = document.createElement("span");
          live.className = "fs-live";
          live.setAttribute("aria-hidden", "true");
          live.style.width = `min(100cqw, ${(100 * doc.width) / doc.height}cqh)`;
          live.innerHTML = services.VizhaStudio.markup(doc, false, {
            displayScale: art.clientWidth / doc.width,
          });
          const images = [...live.querySelectorAll("img")];
          let timeout;
          try {
            await Promise.race([
              Promise.all(images.map((img) => img.decode())),
              new Promise((_, reject) => {
                timeout = setTimeout(
                  () => reject(new Error("Preview timed out")),
                  12000,
                );
              }),
            ]);
          } finally {
            clearTimeout(timeout);
          }
          if (scope.disposed || run !== generation) return;
          art.append(live);
          applied++;
        } catch (error) {
          if (error.name !== "AbortError") failed++;
        } finally {
          if (run === generation) art.removeAttribute("aria-busy");
        }
      }
      working = false;
      if (run === generation && !scope.disposed) status();
    }
    observer = new IntersectionObserver(
      (entries, currentObserver) => {
        if (run !== generation || scope.disposed) return;
        for (const entry of entries)
          if (entry.isIntersecting) {
            currentObserver.unobserve(entry.target);
            queue.push(entry.target);
          }
        if (queue.length) void processQueue();
      },
      { root: rail, rootMargin: "0px 80px" },
    );
    rail.querySelectorAll("[data-rail-open]").forEach((el, i) => {
      if (coupleDesign(items[i]) && items[i].template) observer.observe(el);
    });
    status();
  }
  return {
    order,
    get selectedLanguage() {
      return select.value;
    },
    language,
    update,
    wording: (p) => coupleWording(p, names),
  };
}
