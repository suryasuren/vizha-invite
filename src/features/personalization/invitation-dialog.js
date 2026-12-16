export function initializeInvitationDialog(scope, { languageLabel, fit }) {
  const $ = (selector) => scope.querySelector(selector);
  const dialog = $("#content-dialog");
  if (dialog.hasAttribute("data-invitation-page")) {
    dialog.dataset.invitationPageIndex = dialog.dataset.invitationPage;
    delete dialog.dataset.invitationPage;
  }
  let invitationOpen = false;
  let current = null;
  let pageIndex = 0;
  let artworkRevision = 0;
  let pageAnimations = [];
  let outgoing = null;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  function finishPageTransition() {
    pageAnimations.forEach((animation) => animation.cancel());
    pageAnimations = [];
    outgoing?.remove();
    outgoing = null;
  }
  scope.onDispose(finishPageTransition);
  scope.listen(reducedMotion, "change", finishPageTransition);
  const pageButtons = () => $(".invitation-page-controls");
  let artworkWait = 0;
  function waitForArtwork(frame) {
    const revision = ++artworkWait;
    const pending = [...frame.querySelectorAll("img")].filter(
      (image) => !image.complete,
    );
    if (!pending.length) return;
    // Reveal imported layers together so the editor never shows a partial illustration.
    const card = frame.querySelector(".imported-invitation");
    card?.classList.add("artwork-pending");
    const busy = setTimeout(() => {
      if (revision === artworkWait && !scope.disposed)
        frame.setAttribute("aria-busy", "true");
    }, 120);
    const settled = Promise.all(
      pending.map((image) => image.decode().catch(() => {})),
    );
    Promise.race([
      settled,
      new Promise((done) => setTimeout(done, 15000)),
    ]).then(() => {
      clearTimeout(busy);
      card?.classList.remove("artwork-pending");
      if (revision !== artworkWait || scope.disposed) return;
      frame.removeAttribute("aria-busy");
    });
  }
  function refreshArtwork(direction = 0) {
    if (!current?.renderPage) return;
    const revision = ++artworkRevision;
    const frame = $(".invitation-preview-frame");
    const tree = document.createElement("template");
    tree.innerHTML = current.renderPage(pageIndex);
    const commit = () => {
      if (scope.disposed || revision !== artworkRevision || !frame.isConnected)
        return;
      finishPageTransition();
      const previous = frame.firstElementChild;
      frame.replaceChildren(tree.content);
      frame.removeAttribute("aria-busy");
      const next = frame.firstElementChild;
      if (!direction || reducedMotion.matches || !previous || !next?.animate)
        return;
      outgoing = previous;
      previous.classList.add("invitation-page-outgoing");
      previous.setAttribute("aria-hidden", "true");
      previous.inert = true;
      frame.append(previous);
      const options = {
        duration: 460,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "both",
      };
      pageAnimations = [
        previous.animate(
          [
            { opacity: 1, transform: "translateX(0)" },
            { opacity: 0, transform: `translateX(${-direction * 18}%)` },
          ],
          options,
        ),
        next.animate(
          [
            { opacity: 0, transform: `translateX(${direction * 18}%)` },
            { opacity: 1, transform: "translateX(0)" },
          ],
          options,
        ),
      ];
      pageAnimations.forEach((animation) => {
        animation.id = "vizha-invitation-page";
      });
      const animations = pageAnimations;
      Promise.all(
        animations.map((animation) => animation.finished.catch(() => {})),
      ).then(() => {
        if (pageAnimations === animations) finishPageTransition();
      });
    };
    const images = [...tree.content.querySelectorAll("img")];
    if (images.every((image) => image.complete)) commit();
    else {
      frame.setAttribute("aria-busy", "true");
      Promise.all(images.map((image) => image.decode().catch(() => {}))).then(
        commit,
      );
    }
  }
  function selectPage(index, focus = false) {
    if (!current?.renderPage) return;
    const previousIndex = pageIndex;
    pageIndex = Math.max(
      0,
      Math.min(index, (current.product.pageCount || 1) - 1),
    );
    if (focus && previousIndex === pageIndex) return;
    dialog.dataset.invitationPageIndex = String(pageIndex);
    pageButtons().dataset.page = String(pageIndex);
    refreshArtwork(Math.sign(pageIndex - previousIndex));
    pageButtons()
      .querySelectorAll("button")
      .forEach((button, i) =>
        button.setAttribute("aria-pressed", String(i === pageIndex)),
      );
    if (focus) current.onPage?.(pageIndex);
    if (pageIndex !== previousIndex)
      scope.motion.enter($("#personalize-form"), "invitation-fields");
    if (focus)
      pageButtons()
        .querySelectorAll("button")
        [pageIndex]?.focus({ preventScroll: true });
  }
  function expandPreview(expanded) {
    dialog.toggleAttribute("data-expanded-preview", expanded);
    const toggle = dialog.querySelector(".preview-expand");
    toggle?.setAttribute("aria-expanded", String(expanded));
    toggle?.setAttribute(
      "aria-label",
      expanded ? "Restore preview" : "Expand preview",
    );
  }
  scope.listen(dialog, "cancel", (event) => {
    if (!dialog.hasAttribute("data-expanded-preview")) return;
    event.preventDefault();
    expandPreview(false);
    $(".preview-expand")?.focus();
  });
  scope.listen(dialog, "click", (event) => {
    if (event.target.closest(".preview-expand")) {
      expandPreview(!dialog.hasAttribute("data-expanded-preview"));
      return;
    }
    const button = event.target.closest("button[data-invitation-page]");
    if (button) selectPage(Number(button.dataset.invitationPage), true);
  });
  scope.listen(dialog, "close", () => {
    expandPreview(false);
    scope.motion.cancel("invitation-panel");
    if (!invitationOpen || dialog.open) return;
    artworkRevision++;
    finishPageTransition();
    invitationOpen = false;
    const url = new URL(location.href);
    if (!url.searchParams.has("design") && !url.searchParams.has("edit"))
      return;
    url.searchParams.delete("design");
    url.searchParams.delete("edit");
    history.replaceState(
      history.state,
      "",
      url.pathname + url.search + url.hash,
    );
  });

  return {
    refreshArtwork,
    selectPage,
    get pageIndex() {
      return pageIndex;
    },
    show({
      product,
      language,
      art,
      panel,
      view,
      focusTab = false,
      languageMessage,
      renderPage,
      onPage,
    }) {
      invitationOpen = true;
      const wasOpen = dialog.open;
      let shell = $(".invitation-dialog-shell");
      if (!shell) {
        $("#dialog-content").innerHTML =
          `<section class="invitation-dialog-shell"><button type="button" class="invitation-dialog-back" data-quick-back aria-label="Back to design details" title="Back to design details" hidden>←</button><div class="invitation-dialog-preview"><button class="preview-expand" type="button" aria-label="Expand preview" aria-expanded="false"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 4h6v6M4 14v6h6M4 20 20 4"/><path d="M20 10h-6V4m0 6 7-7M4 14h6v6m0-6-7 7"/></svg></button><div class="preview-art invitation-preview-frame"></div><div class="invitation-page-controls" role="group" aria-label="Invitation pages" hidden></div><p class="invitation-preview-caption"></p><p id="editor-fit" role="status"></p></div><div class="invitation-dialog-panel"></div></section>`;
        shell = $(".invitation-dialog-shell");
      }
      const frame = $(".invitation-preview-frame");
      const languageSwitch =
        wasOpen &&
        focusTab &&
        view === "preview" &&
        dialog.dataset.view === "preview" &&
        dialog.dataset.productId === String(product.id) &&
        !!$(`#preview-tab-${language}`);
      const identity = `${product.id}:${language}`;
      const changedArt = shell.dataset.invitation !== identity;
      current = { product, renderPage, onPage };
      pageIndex = changedArt
        ? 0
        : Number(dialog.dataset.invitationPageIndex || 0);
      const multiplePages = product.pageCount > 1 && renderPage;
      pageButtons().hidden = !multiplePages;
      pageButtons().dataset.page = String(pageIndex);
      pageButtons().innerHTML = multiplePages
        ? ["Page 1", "Page 2"]
            .map(
              (label, i) =>
                `<button type="button" data-invitation-page="${i}" aria-pressed="${i === pageIndex}">${label}</button>`,
            )
            .join("")
        : "";
      if (changedArt) {
        frame.innerHTML = art;
        waitForArtwork(frame);
        shell.dataset.invitation = identity;
        $("#editor-fit").textContent = "";
      }
      dialog.dataset.view = view;
      dialog.dataset.productId = product.id;
      dialog.dataset.invitationLanguage = language;
      const editing = view === "personalize";
      expandPreview(false);
      $(".preview-expand").hidden = editing;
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
      if (languageSwitch) {
        // Keep the focused controls and scroll position stable between languages.
        for (const tab of right.querySelectorAll("[data-preview-language]")) {
          const selected = tab.dataset.previewLanguage === language;
          tab.setAttribute("aria-selected", String(selected));
          tab.tabIndex = selected ? 0 : -1;
        }
        $("#preview-language-note").textContent =
          languageMessage || languageLabel(language);
      } else {
        right.className = `invitation-dialog-panel ${editing ? "quick-details" : "preview-copy"}`;
        right.innerHTML = panel;
      }
      if (!editing && !$(`#preview-tab-${language}`)) {
        frame.setAttribute("role", "region");
        frame.removeAttribute("aria-labelledby");
        frame.setAttribute("aria-label", "Invitation preview");
      } else frame.removeAttribute("aria-label");
      if (renderPage) selectPage(pageIndex);
      right.scrollTop = scrollTop;
      $("[data-quick-back]").hidden = !editing;
      dialog.scrollTop = 0;
      if (!wasOpen) dialog.showModal();
      document.body.classList.add("dialog-open");
      if (!languageSwitch) {
        scope.motion.cancel("dialog");
        scope.motion.enter(
          wasOpen ? right : $("#dialog-content"),
          wasOpen ? "invitation-panel" : "dialog",
        );
      }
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
