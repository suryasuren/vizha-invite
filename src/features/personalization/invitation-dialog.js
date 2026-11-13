export function initializeInvitationDialog(scope, { languageLabel, fit }) {
  const $ = (selector) => scope.querySelector(selector);
  const dialog = $("#content-dialog");
  let invitationOpen = false;
  scope.listen(dialog, "close", () => {
    scope.motion.cancel("invitation-panel");
    if (!invitationOpen || dialog.open) return;
    invitationOpen = false;
    const url = new URL(location.href);
    if (!url.searchParams.has("design") && !url.searchParams.has("edit"))
      return;
    // A dismissed deep link must not reopen on refresh or a later history visit.
    // Keep catalogue filters, language, hash and Next's existing history state.
    url.searchParams.delete("design");
    url.searchParams.delete("edit");
    history.replaceState(
      history.state,
      "",
      url.pathname + url.search + url.hash,
    );
  });

  return {
    show({ product, language, art, panel, view, focusTab = false }) {
      invitationOpen = true;
      const wasOpen = dialog.open;
      let shell = $(".invitation-dialog-shell");
      if (!shell) {
        $("#dialog-content").innerHTML =
          `<section class="invitation-dialog-shell"><button type="button" class="invitation-dialog-back" data-quick-back aria-label="Back to design details" title="Back to design details" hidden>←</button><div class="invitation-dialog-preview"><div class="preview-art invitation-preview-frame"></div><p class="invitation-preview-caption"></p><p id="editor-fit" role="status"></p></div><div class="invitation-dialog-panel"></div></section>`;
        shell = $(".invitation-dialog-shell");
      }
      const frame = $(".invitation-preview-frame");
      const identity = `${product.id}:${language}`;
      const changedArt = shell.dataset.invitation !== identity;
      if (changedArt) {
        frame.innerHTML = art;
        shell.dataset.invitation = identity;
        $("#editor-fit").textContent = "";
      }
      dialog.dataset.view = view;
      dialog.dataset.productId = product.id;
      dialog.dataset.invitationLanguage = language;
      const editing = view === "personalize";
      frame.id = editing ? "editor-art" : "preview-invitation";
      if (editing) {
        frame.removeAttribute("role");
        frame.removeAttribute("tabindex");
        frame.removeAttribute("aria-labelledby");
      } else {
        frame.setAttribute("role", "tabpanel");
        frame.setAttribute("tabindex", "0");
        frame.setAttribute("aria-labelledby", `preview-tab-${language}`);
      }
      $(".invitation-preview-caption").textContent =
        `Live preview · ${languageLabel(language)}`;
      const right = $(".invitation-dialog-panel");
      const scrollTop = focusTab ? right.scrollTop : 0;
      right.className = `invitation-dialog-panel ${editing ? "quick-details" : "preview-copy"}`;
      right.innerHTML = panel;
      right.scrollTop = scrollTop;
      $("[data-quick-back]").hidden = !editing;
      dialog.scrollTop = 0;
      if (!wasOpen) dialog.showModal();
      document.body.classList.add("dialog-open");
      scope.motion.cancel("dialog");
      scope.motion.enter(
        wasOpen ? right : $("#dialog-content"),
        wasOpen ? "invitation-panel" : "dialog",
      );
      const focus = focusTab
        ? $(`#preview-tab-${language}`)
        : editing
          ? $("[data-quick-back]")
          : $(".dialog-close");
      focus?.focus({ preventScroll: true });
      if (changedArt) {
        const card = frame.querySelector(".live-invitation");
        scope.requestAnimationFrame(() => fit(card));
        document.fonts.ready.then(() => {
          if (!scope.disposed && card?.isConnected) fit(card);
        });
      }
    },
  };
}
