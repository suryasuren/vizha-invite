// The software keyboard can shrink the visible area without resizing the page.
// Keep pinch zoom native and leave normal browsing and desktop layout alone.
export function watchEditorViewport(scope, editor) {
  const viewport = window.visualViewport;
  if (!viewport || !editor) return;
  let frame;
  const reset = () => {
    delete editor.dataset.keyboard;
    editor.style.removeProperty("--visible-height");
    editor.style.removeProperty("--visible-top");
  };
  const update = () => {
    const field = document.activeElement;
    if (
      innerWidth > 960 ||
      viewport.scale !== 1 ||
      innerHeight - viewport.height < 100 ||
      !editor.contains(field)
    ) {
      if (editor.hasAttribute("data-keyboard")) reset();
      return;
    }
    editor.dataset.keyboard = "";
    editor.style.setProperty("--visible-height", `${viewport.height}px`);
    editor.style.setProperty("--visible-top", `${viewport.offsetTop}px`);
    if (!frame && field.matches("textarea,input,[contenteditable=true]")) {
      frame = scope.requestAnimationFrame(() => {
        frame = undefined;
        if (
          document.activeElement === field &&
          editor.hasAttribute("data-keyboard")
        )
          field.scrollIntoView({ block: "nearest", behavior: "instant" });
      });
    }
  };
  scope.listen(viewport, "resize", update);
  scope.listen(viewport, "scroll", update);
  scope.listen(editor, "focusin", update);
  scope.listen(editor, "close", reset);
  scope.onDispose(reset);
}
