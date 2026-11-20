export default function initialize(scope, services) {
  services.VizhaStudioDOM = (() => {
    const key = (n) => {
      if (n.nodeType !== 1) return null;
      for (const a of [
        "data-inspector-section",
        "data-layer",
        "data-row",
        "id",
        "data-prop",
        "data-select",
        "data-visibility",
      ])
        if (n.hasAttribute(a))
          return n.tagName + ":" + a + ":" + n.getAttribute(a);
      if (n.tagName === "LABEL") {
        const c = n.querySelector(
          "[data-prop],input[id],select[id],textarea[id]",
        );
        if (c) return "LABEL:" + key(c);
      }
      for (const a of [
        "data-action",
        "data-tool",
        "data-text-case",
        "data-text-action",
        "data-text-step",
      ])
        if (n.hasAttribute(a))
          return (
            n.tagName +
            ":" +
            a +
            ":" +
            n.getAttribute(a) +
            ":" +
            (n.dataset.align || "")
          );
      if (n.tagName === "DETAILS")
        return "DETAILS:" + n.querySelector("summary")?.textContent;
      return null;
    };
    function node(old, next) {
      if (old.nodeType !== next.nodeType || old.nodeName !== next.nodeName) {
        old.replaceWith(next.cloneNode(true));
        return;
      }
      if (old.nodeType === 3) {
        if (old.nodeValue !== next.nodeValue) old.nodeValue = next.nodeValue;
        return;
      }
      if (old.nodeType !== 1) return;
      if (old.isContentEditable && old.contains(document.activeElement)) return;
      const editing =
        old === document.activeElement &&
        ["INPUT", "TEXTAREA"].includes(old.tagName);
      for (const a of [...old.attributes])
        if (!next.hasAttribute(a.name) && !(editing && a.name === "value"))
          old.removeAttribute(a.name);
      for (const a of [...next.attributes])
        if (
          !(editing && a.name === "value") &&
          old.getAttribute(a.name) !== a.value
        )
          old.setAttribute(a.name, a.value);
      if (old.tagName === "TEXTAREA") {
        if (!editing && old.value !== next.value) old.value = next.value;
        return;
      }
      if (old.tagName === "INPUT") {
        if (old.type === "checkbox" || old.type === "radio")
          old.checked = next.checked;
        else if (!editing && old.value !== next.value) old.value = next.value;
        return;
      }
      children(old, next);
      if (old.tagName === "SELECT" && old.value !== next.value)
        old.value = next.value;
    }
    function children(parent, next) {
      const existing = [...parent.childNodes],
        map = new Map(existing.map((n) => [key(n), n]).filter(([k]) => k)),
        used = new Set();
      for (const [i, wanted] of [...next.childNodes].entries()) {
        const k = key(wanted);
        let current = k ? map.get(k) : parent.childNodes[i];
        if (
          !current ||
          used.has(current) ||
          current.nodeName !== wanted.nodeName ||
          (!k && key(current))
        ) {
          current = wanted.cloneNode(true);
          parent.insertBefore(current, parent.childNodes[i] || null);
          node(current, wanted);
        } else {
          const at = parent.childNodes[i];
          if (current !== at) {
            if (parent.moveBefore && current.isConnected)
              parent.moveBefore(current, at || null);
            else parent.insertBefore(current, at || null);
          }
          node(current, wanted);
        }
        used.add(current);
      }
      for (const n of [...parent.childNodes]) if (!used.has(n)) n.remove();
    }
    function patch(parent, next) {
      const active = document.activeElement,
        focused = parent.contains(active),
        start = focused ? active.selectionStart : null,
        end = focused ? active.selectionEnd : null;
      children(parent, next);
      if (focused && active.isConnected && document.activeElement !== active) {
        active.focus({
          preventScroll: true,
        });
        if (typeof start === "number")
          try {
            active.setSelectionRange(start, end);
          } catch {}
      }
    }
    function html(parent, markup) {
      const t = document.createElement("template");
      t.innerHTML = markup;
      patch(parent, t.content);
    }
    return {
      patch,
      html,
    };
  })();
}
