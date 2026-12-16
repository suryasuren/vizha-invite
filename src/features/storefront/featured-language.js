import { designsInLanguage } from "./featured-designs";
import { siteLanguageNames } from "@/lib/site-language";

export function featuredLanguage(scope, tools, labels, icon, refresh) {
  const picker = document.createElement("div");
  picker.className = "fs-language";
  const choices = { "": "All languages", ...siteLanguageNames };
  picker.innerHTML = `<button type="button" class="fs-language-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="fs-options">
    ${icon("globe")}<span class="fs-sr">Preview language, </span><span class="fs-selection">All languages</span>
  </button>
  <div class="fs-language-panel" hidden>
    <div class="fs-language-heading"><span>Preview language</span><span>Designs</span></div>
    <div id="fs-options" role="listbox" aria-label="Preview language">
      ${Object.entries(choices)
        .map(
          ([key, name]) => `
        <button type="button" role="option" value="${key}" tabindex="-1" aria-selected="${!key}">
          ${icon("check")}${key ? labels[key] : name}
          ${key && name !== labels[key] ? `<span lang="${key}">${name}</span>` : ""}
          <span class="fs-total"></span>
        </button>`,
        )
        .join("")}
    </div>
  </div>`;
  tools.prepend(picker);
  const trigger = picker.querySelector(".fs-language-trigger");
  const panel = picker.querySelector(".fs-language-panel");
  const options = [...panel.querySelectorAll("button")];
  let selected = options[0];

  function close(restoreFocus = false) {
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }
  function open() {
    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    selected.focus();
  }
  scope.listen(trigger, "click", () => (panel.hidden ? open() : close()));
  scope.listen(picker, "keydown", (event) => {
    const index = options.indexOf(event.target);
    if (event.key === "Escape" && !panel.hidden) {
      event.preventDefault();
      close(true);
      return;
    }
    const target = {
      ArrowDown: Math.min(index + 1, options.length - 1),
      ArrowUp: Math.max(index - 1, 0),
      Home: 0,
      End: options.length - 1,
    }[event.key];
    if (typeof target !== "number") return;
    event.preventDefault();
    if (panel.hidden) open();
    else options[target].focus();
  });
  function dismissOutside(event) {
    if (!panel.hidden && !picker.contains(event.target)) close();
  }
  scope.listen(document, "pointerdown", dismissOutside);
  scope.listen(document, "focusin", dismissOutside);
  for (const option of options) {
    scope.listen(option, "click", () => {
      const changed = selected !== option;
      selected.setAttribute("aria-selected", "false");
      selected = option;
      selected.setAttribute("aria-selected", "true");
      picker.querySelector(".fs-selection").textContent = option.value
        ? labels[option.value]
        : choices[""];
      close(true);
      if (changed) refresh();
    });
  }
  return {
    get value() {
      return selected.value;
    },
    updateCounts(products) {
      for (const option of options) {
        const key = option.value;
        const count = designsInLanguage(products, key).length;
        option.querySelector(".fs-total").textContent = String(count);
      }
    },
  };
}
