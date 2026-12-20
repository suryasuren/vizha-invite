export default function initialize(scope) {
  (function () {
    const SELECTOR =
      ".language-settings select, #product-language, .vz-site-language select";
    const valueProp = Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      "value",
    );
    const indexProp = Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      "selectedIndex",
    );
    let uid = 0;
    let closeOpen = null;
    function enhance(select) {
      if (select.dataset.vzPick) return;
      select.dataset.vzPick = "1";
      const id = `vz-pick-${++uid}`;
      const wrap = document.createElement("div");
      wrap.className = "vz-pick";
      wrap.dataset.for = select.id;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "vz-pick-button";
      button.id = `${id}-button`;
      button.setAttribute("aria-haspopup", "listbox");
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", `${id}-list`);
      const current = document.createElement("span");
      current.className = "vz-pick-value";
      button.append(current);
      const list = document.createElement("ul");
      list.className = "vz-pick-list";
      list.id = `${id}-list`;
      list.setAttribute("role", "listbox");
      list.tabIndex = -1;
      list.hidden = true;
      wrap.append(button, list);
      select.after(wrap);
      // Inert selects retain their intrinsic size beneath the custom button.
      if (!select.inert) select.classList.add("vz-pick-native");
      const previousTabIndex = select.getAttribute("tabindex");
      select.tabIndex = -1;
      select.setAttribute("aria-hidden", "true");
      scope.onDispose(() => {
        wrap.remove();
        delete select.dataset.vzPick;
        delete select.value;
        delete select.selectedIndex;
        select.classList.remove("vz-pick-native");
        select.removeAttribute("aria-hidden");
        if (previousTabIndex === null) select.removeAttribute("tabindex");
        else select.setAttribute("tabindex", previousTabIndex);
      });
      const label =
        select.closest("label") ||
        scope.querySelector(`label[for="${select.id}"]`);
      if (select.hasAttribute("aria-label")) {
        button.dataset.name = select.getAttribute("aria-label");
        list.setAttribute("aria-label", button.dataset.name);
      } else if (label) {
        const own = [...label.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent.trim())
          .join(" ")
          .trim();
        const name = label.contains(select)
          ? own
          : label.textContent.trim().replace(/\s+/g, " ");
        list.setAttribute("aria-label", name);
        button.dataset.name = name;
        scope.listen(label, "click", (event) => {
          if (wrap.contains(event.target)) return;
          event.preventDefault();
          button.focus();
        });
      }
      let active = -1;
      let typed = "";
      let typedTimer = 0;
      const items = () => [...list.children];
      function sync() {
        const option = select.options[select.selectedIndex];
        current.textContent = option ? option.textContent : "";
        if (option?.lang) current.lang = option.lang;
        current.classList.toggle("is-placeholder", !select.value);
        if (button.dataset.name)
          button.setAttribute(
            "aria-label",
            `${button.dataset.name}: ${current.textContent}`,
          );
        items().forEach((item, index) =>
          item.setAttribute(
            "aria-selected",
            String(index === select.selectedIndex),
          ),
        );
      }
      function build() {
        list.replaceChildren(
          ...[...select.options].map((option, index) => {
            const item = document.createElement("li");
            item.id = `${id}-o${index}`;
            item.setAttribute("role", "option");
            item.dataset.index = index;
            if (option.lang) item.lang = option.lang;
            item.textContent = option.textContent;
            return item;
          }),
        );
        sync();
      }
      function setActive(index, scroll = true) {
        const all = items();
        if (!all.length) return;
        active = Math.max(0, Math.min(all.length - 1, index));
        all.forEach((item, i) =>
          item.classList.toggle("is-active", i === active),
        );
        list.setAttribute("aria-activedescendant", all[active].id);
        if (scroll)
          all[active].scrollIntoView({
            block: "nearest",
          });
      }
      function open() {
        if (closeOpen) closeOpen(false);
        const box = button.getBoundingClientRect();
        const frame = (
          wrap.closest("dialog") || document.documentElement
        ).getBoundingClientRect();
        const below = Math.min(innerHeight, frame.bottom) - box.bottom - 16;
        const above = box.top - Math.max(0, frame.top) - 16;
        const up = below < 220 && above > below;
        wrap.classList.toggle("is-up", up);
        list.style.maxHeight = `${Math.max(160, Math.min(288, up ? above : below))}px`;
        list.hidden = false;
        wrap.classList.add("is-open");
        button.setAttribute("aria-expanded", "true");
        setActive(select.selectedIndex < 0 ? 0 : select.selectedIndex);
        list.focus({
          preventScroll: true,
        });
        closeOpen = close;
      }
      function close(returnFocus = true) {
        list.hidden = true;
        wrap.classList.remove("is-open");
        button.setAttribute("aria-expanded", "false");
        if (closeOpen === close) closeOpen = null;
        if (returnFocus)
          button.focus({
            preventScroll: true,
          });
      }
      function choose(index) {
        if (index !== select.selectedIndex) {
          indexProp.set.call(select, index);
          sync();
          select.dispatchEvent(
            new Event("input", {
              bubbles: true,
            }),
          );
          select.dispatchEvent(
            new Event("change", {
              bubbles: true,
            }),
          );
        }
        close();
      }
      Object.defineProperty(select, "value", {
        configurable: true,
        get() {
          return valueProp.get.call(this);
        },
        set(v) {
          valueProp.set.call(this, v);
          sync();
        },
      });
      Object.defineProperty(select, "selectedIndex", {
        configurable: true,
        get() {
          return indexProp.get.call(this);
        },
        set(v) {
          indexProp.set.call(this, v);
          sync();
        },
      });
      scope.listen(select, "change", sync);
      scope.observe(MutationObserver, build).observe(select, {
        childList: true,
        subtree: true,
      });
      scope.listen(button, "click", () => (list.hidden ? open() : close()));
      scope.listen(button, "keydown", (event) => {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
          event.preventDefault();
          open();
        }
      });
      scope.listen(list, "keydown", (event) => {
        const last = items().length - 1;
        const moves = {
          ArrowDown: active + 1,
          ArrowUp: active - 1,
          Home: 0,
          End: last,
          PageDown: active + 8,
          PageUp: active - 8,
        };
        if (event.key in moves) {
          event.preventDefault();
          setActive(moves[event.key]);
          return;
        }
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          choose(active);
          return;
        }
        if (event.key === "Tab") {
          close(false);
          return;
        }
        if (
          event.key.length === 1 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.altKey
        ) {
          scope.clearTimeout(typedTimer);
          typed += event.key.toLowerCase();
          typedTimer = scope.setTimeout(() => {
            typed = "";
          }, 600);
          const all = items();
          const start = typed.length === 1 ? active + 1 : active;
          for (let step = 0; step < all.length; step++) {
            const index = (start + step) % all.length;
            if (all[index].textContent.trim().toLowerCase().startsWith(typed)) {
              setActive(index);
              break;
            }
          }
        }
      });
      scope.listen(list, "click", (event) => {
        const item = event.target.closest("[role=option]");
        if (item) choose(Number(item.dataset.index));
      });
      scope.listen(list, "pointermove", (event) => {
        const item = event.target.closest("[role=option]");
        if (item && Number(item.dataset.index) !== active)
          setActive(Number(item.dataset.index), false);
      });
      scope.listen(list, "focusout", (event) => {
        if (!list.hidden && !wrap.contains(event.relatedTarget)) close(false);
      });
      build();
    }
    scope.listen(
      window,
      "keydown",
      (event) => {
        if (event.key === "Escape" && closeOpen) {
          event.preventDefault();
          event.stopPropagation();
          closeOpen();
        }
      },
      true,
    );
    scope.listen(document, "pointerdown", (event) => {
      if (closeOpen && !event.target.closest(".vz-pick.is-open"))
        closeOpen(false);
    });
    function scan(root) {
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      if (root.matches(SELECTOR)) enhance(root);
      root.querySelectorAll(SELECTOR).forEach(enhance);
    }
    scan(document.body);
    scope
      .observe(MutationObserver, (records) => {
        if (closeOpen && !scope.querySelector(".vz-pick.is-open"))
          closeOpen(false);
        for (const record of records)
          for (const node of record.addedNodes) scan(node);
      })
      .observe(document.body, {
        childList: true,
        subtree: true,
      });
  })();
}
