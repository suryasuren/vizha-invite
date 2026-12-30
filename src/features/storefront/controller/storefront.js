import { designsInLanguage } from "../featured-designs";
import { initializeFeaturedPreviews } from "../featured-previews";
import { responsiveImageAttributes } from "../../../lib/responsive-image.js";
import { notify as showNotification } from "@/lib/notifications";
import { comingSoonMessage } from "@/lib/coming-soon";
import { initializeInvitationDialog } from "../../personalization/invitation-dialog";
import { fitInvitationWording } from "../../personalization/fit-wording";
import {
  catalogueCardMarkup,
  formatPrice,
  emptyCatalogueMarkup,
  localizedImage,
} from "../cards";
import {
  initializeCatalogueTabs,
  initializeFeaturedTabs,
} from "../catalogue-tabs";
import { initializeQuickEditor } from "../../personalization/quick-editor";
import { wording } from "../../personalization/storage";
import {
  loadCatalogue as fetchCatalogue,
  assetURL,
  ensureTemplate,
  cancelTemplateLoad,
} from "../catalogue-client";
import {
  parseSiteLanguage,
  siteLanguageFromCookie,
  siteMessages,
} from "@/lib/site-language";
export default function initialize(scope, services) {
  const catalogue = services.catalogue;
  document.documentElement.classList.add("js");
  const $ = (selector) => scope.querySelector(selector);
  const updateTabIndicator = initializeCatalogueTabs(scope);
  const updateFeaturedTabs = initializeFeaturedTabs(scope);
  const icon = (name) =>
    `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const escapeHTML = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const locale = services.InvitationLocale;
  // Website language of the home "Featured designs" section, as rendered by
  // the server (separate from the invitation preview language above).
  const featuredText = siteMessages(
    parseSiteLanguage(
      scope.querySelector("[data-site-language]")?.dataset.siteLanguage,
    ),
  ).featured;
  const priceFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
  const productSearchCache = new WeakMap();
  function searchText(p, description = false) {
    let text = productSearchCache.get(p);
    if (!text) {
      text =
        `${p.name} ${p.languageLabel} ${p.searchTerms || ""} ${p.categories.join(" ")} ${p.categories.map((c) => occasionSearchTerms[c] || "").join(" ")}`.toLocaleLowerCase();
      productSearchCache.set(p, text);
    }
    return description
      ? text + " " + (p.description || "").toLocaleLowerCase()
      : text;
  }
  const restoredCatalogue = history.state?.vizhaCatalogue;
  const lastMarkup = new WeakMap();
  function replaceChangedMarkup(element, markup) {
    if (lastMarkup.get(element) === markup) return false;
    element.innerHTML = markup;
    lastMarkup.set(element, markup);
    return true;
  }
  const isHome = document.body.dataset.page === "home";
  let homeOccasion = "all";

  function openCollection(parameters = {}) {
    const query = new URLSearchParams(parameters).toString();
    scope.navigate(`/e-invitations/${query ? "?" + query : ""}`, false);
  }
  let languageReturnProduct = null;
  // Website language: a design offered in it shows that language's artwork,
  // and its preview opens in that language.
  const siteLanguage = siteLanguageFromCookie();
  const normalizeProducts = (records) =>
    records.map((product) => ({
      ...product,
      originalImage: product.image,
      image: assetURL(localizedImage(product, siteLanguage)),
    }));
  const products = normalizeProducts(catalogue.products);
  const byId = new Map(products.map((p) => [p.id, p]));
  const cardNodes = new Map(
    [...scope.querySelectorAll("#product-grid [data-product]")].map(
      (element) => {
        const id = Number(element.dataset.product);
        return [
          id,
          {
            element,
            product: byId.get(id),
          },
        ];
      },
    ),
  );
  let catalogueRendered = false;
  let currentFilter = "all";
  let currentTheme = "all";
  const designThemes = {
    all: "All themes",
    murugan: "Murugan",
    "murugan-valli": "Murugan & Valli",
    shiva: "Shiva",
    "shiva-parvati": "Shiva & Parvati",
    "little-murugan": "Little Murugan",
    "little-shiva-parvati": "Little Shiva & Parvati",
    temple: "Temple exteriors",
    krishna: "Krishna",
    christian: "Christian",
    muslim: "Muslim / Nikah",
  };
  const occasionLabels = {
    all: "All occasions",
    wedding: "Wedding",
    engagement: "Engagement",
    celebrations: "Celebrations",
    reception: "Reception",
    "save-the-date": "Save the date",
    "baby-shower": "Baby shower",
    "ear-piercing": "Ear piercing",
    housewarming: "Housewarming",
    naming: "Naming ceremony",
    birthday: "Birthday",
    "manjal-neerattu-vizha": "Coming of age",
  };
  // The server draws a linked occasion (?occasion=birthday) already selected;
  // start from it so the first render keeps the server's cards in place.
  if (!isHome) {
    const linked = new URLSearchParams(location.search).get("occasion");
    if (
      linked &&
      Object.hasOwn(occasionLabels, linked) &&
      document.querySelector(`#product-grid[aria-labelledby="tab-${linked}"]`)
    )
      currentFilter = linked;
  }
  const occasionSearchTerms = {
    wedding:
      "muhurtham muhurtam kalyanam thirumanam pelli vivaham maduve shaadi திருமணம்",
    engagement:
      "nichayam nichayathartham nischayathartham nischitartham நிச்சயதார்த்தம்",
    "baby-shower": "seemantham seemantham valaikappu வளைகாப்பு சீமந்தம்",
    housewarming:
      "griha pravesh grihapravesh gruhapravesam puthumanai puguvizha புதுமனை",
    "ear-piercing": "kaathani kathani kadhani vizha காதணி",
    naming: "namakaranam namakarana பெயர் சூட்டு",
    birthday: "pirandhanal பிறந்தநாள்",
  };
  let loading = false;
  let needsCatalogue = Boolean(catalogue.hasMore);
  const storageKey = "vow-and-bloom-saved-v1";
  let saved;
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || "[]");
    saved = new Set(
      Array.isArray(stored) ? stored.filter(Number.isInteger) : [],
    );
  } catch {
    saved = new Set();
  }
  const dialog = $("#content-dialog");
  const invitationDialog = initializeInvitationDialog(scope, {
    languageLabel: (language) => locale.labels[language],
    fit: fitEditorWording,
  });
  const menu = $("#menu-dialog");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  scope.listen(
    document,
    "error",
    (event) => {
      if (!(event.target instanceof HTMLImageElement)) return;
      const link = event.target.closest(".product-art>a,.ec-art");
      if (!link || link.querySelector(".image-fallback")) return;
      event.target.hidden = true;
      const message = document.createElement("span");
      message.className = "image-fallback";
      message.textContent =
        "Artwork preview unavailable. Open the design to take a closer look.";
      link.append(message);
    },
    true,
  );
  function catalogueLanguage() {
    const context = locale.context();
    return services.InvitationPreview.languages.includes(context.language)
      ? context.language
      : locale.stateLanguages[context.state] || "ta";
  }
  // A chosen invitation language wins; otherwise a design offered in the
  // website language opens in it, matching the artwork on its card.
  function designLanguage(p) {
    return locale.context().source !== "choice" &&
      p.languages?.includes(siteLanguage)
      ? siteLanguage
      : catalogueLanguage();
  }
  const scenes = Object.fromEntries(
    [
      [
        "temple-dawn",
        "Temple at Dawn",
        "A warm temple courtyard, imagined for a cinematic celebration.",
      ],
      [
        "jasmine-garden",
        "The Jasmine Garden",
        "An intimate floral world for a beautiful beginning.",
      ],
      [
        "lotus-lake",
        "Lotus Lake",
        "A quiet lakeside setting for a celebration of your own.",
      ],
      [
        "tamil-paper-keepsake",
        "Tamil Blessings on Paper",
        "Tamil wedding stationery with jasmine, traditional lamps, and a maroon envelope.",
      ],
      [
        "paper-maroon",
        "The Mandap Paper Collection",
        "A rich maroon keepsake with delicate architectural detail.",
      ],
    ].map(([key, name, description]) => [
      key,
      {
        name,
        description,
        image: `/assets/vow-and-bloom/${key}.webp`,
      },
    ]),
  );
  function languageOptions(selected, includeAll = true) {
    return Object.entries(locale.labels)
      .filter(([key]) => includeAll || key !== "all")
      .map(
        ([key, label]) =>
          `<option value="${key}"${key === selected ? " selected" : ""}>${label}</option>`,
      )
      .join("");
  }
  const previewLanguages = new Map();
  const nativeLanguageLabels = {
    ta: "தமிழ்",
    te: "తెలుగు",
    kn: "ಕನ್ನಡ",
    ml: "മലയാളം",
    hi: "हिन्दी",
    en: "Aa",
  };
  function previewLanguageMarkup(language, message, product) {
    return `<div class="preview-language"><span class="preview-language-label" id="preview-language-label">Invitation language</span><div class="preview-language-tabs" role="tablist" aria-labelledby="preview-language-label">${Object.entries(
      nativeLanguageLabels,
    )
      .filter(([key]) => !product?.languages || product.languages.includes(key))
      .map(
        ([key, label]) =>
          `<button type="button" role="tab" id="preview-tab-${key}" data-preview-language="${key}" aria-controls="preview-invitation" aria-selected="${key === language}" tabindex="${key === language ? "0" : "-1"}"><span lang="${key}">${label}</span>${key !== "en" ? `<small>${locale.labels[key]}</small>` : "<small>English</small>"}</button>`,
      )
      .join(
        "",
      )}</div><span id="preview-language-note" class="vz-sr-only" role="status">${escapeHTML(message || locale.labels[language])}</span></div>`;
  }
  let featuredPreviewId = null;
  function featuredWording(p) {
    return featuredPreviewId === p.id
      ? featuredPreviews?.wording(p)
      : undefined;
  }
  function invitationMarkup(p, language, pageIndex = 0) {
    const sample = services.InvitationPreview.content(p, language);
    return sample
      ? services.VizhaStudio.template(
          p,
          language,
          wording(
            sample,
            quickEditor.previewDraft(p.id, language) || featuredWording(p),
          ),
          pageIndex,
        )
      : `<img src="${escapeHTML(p.image)}" alt="${escapeHTML(p.name)}">`;
  }
  let previewRequest = 0;
  function cancelPreview() {
    previewRequest++;
    clearPreviewLoading();
    cancelTemplateLoad(scope);
  }
  let clearPreviewLoading = () => {};
  function previewLoading(source) {
    clearPreviewLoading();
    if (!source?.isConnected) return () => {};
    const timer = setTimeout(() => {
      source.setAttribute("data-preview-loading", "");
      source.setAttribute("aria-busy", "true");
    }, 120);
    const clear = () => {
      clearTimeout(timer);
      source.removeAttribute("data-preview-loading");
      source.removeAttribute("aria-busy");
      if (clearPreviewLoading === clear) clearPreviewLoading = () => {};
    };
    clearPreviewLoading = clear;
    return clear;
  }
  scope.listen(dialog, "close", cancelPreview);
  scope.onDispose(() => clearPreviewLoading());
  // Use artwork titles only while these catalogue names repeat the product code.
  const previewTitles = new Map([
    ["VI-01-0008", "Silk & Gold"],
    ["VI-01-0009", "Murugan & Valli"],
    ["VI-01-0010", "Temple Courtyard"],
    ["VI-01-0011", "Lakeside Blush"],
    ["VI-01-0012", "Saffron & Ivory"],
  ]);
  async function showPreview(
    p,
    message,
    requestedLanguage,
    focusTab = false,
    source,
  ) {
    if (!p) return;
    const request = ++previewRequest;
    const stopLoading = previewLoading(source);
    try {
      p = await ensureTemplate(scope, p);
    } catch (error) {
      stopLoading();
      if (
        !scope.disposed &&
        request === previewRequest &&
        error.name !== "AbortError"
      )
        showNotification(error.message, "error");
      return;
    }
    stopLoading();
    if (scope.disposed || request !== previewRequest) return;
    const requested =
      requestedLanguage || previewLanguages.get(p.id) || designLanguage(p);
    const language =
      p.languages && !p.languages.includes(requested)
        ? p.languages[0]
        : requested;
    if (source || !dialog.open)
      featuredPreviewId = source?.hasAttribute("data-rail-open") ? p.id : null;
    if (p.id) previewLanguages.set(p.id, language);
    const occasion = occasionLabels[p.categories?.[0]];
    const priceText =
      typeof p.price === "number" && Number.isFinite(p.price) && p.price >= 0
        ? priceFormatter.format(p.price).replace(/\.00$/, "")
        : "";
    const title =
      p.name && p.name !== p.code
        ? p.name
        : previewTitles.get(p.code) || `${occasion || "Digital"} Invitation`;
    const header = `<header class="preview-heading">
      <span class="eyebrow preview-eyebrow">${occasion ? `${escapeHTML(occasion)} · ` : ""}E-invitation</span>
      <h2 id="dialog-title">${escapeHTML(title)}</h2>
      ${p.code ? `<small class="preview-code">Invitation ID <span aria-hidden="true">·</span> <b>${escapeHTML(p.code)}</b></small>` : ""}
      ${priceText ? `<div class="preview-price">${priceText} <small>+ GST</small></div>` : ""}
    </header>`;
    const copy = !p.id
      ? header
      : `${header}
      ${p.languages && p.languages.length < 2 ? "" : previewLanguageMarkup(language, message, p)}
      <ul class="preview-benefits">
        <li>${icon("edit")}Edit names, dates and wording</li>
        <li>${icon("eye")}Preview free before you pay</li>
        <li><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 6 9 6 9-6"/></svg>Email delivery after payment</li>
      </ul>
      <div class="preview-buy">
        <button type="button" class="button button-primary personalize-button" data-personalize="${p.id}">Personalize invitation ${icon("arrow")}</button>
        <button type="button" class="preview-save" data-save="${p.id}" aria-pressed="${saved.has(p.id)}" aria-label="${saved.has(p.id) ? "Unsave" : "Save"} ${escapeHTML(title)}" title="Save to favourites">${icon("heart")}<span class="vz-sr-only">${saved.has(p.id) ? "Saved" : "Save"}</span></button>
      </div>`;
    if (p.id) {
      invitationDialog.show({
        product: p,
        language,
        art: invitationMarkup(p, language),
        panel: copy,
        view: "preview",
        focusTab,
        languageMessage: message,
        renderPage:
          p.pageCount > 1
            ? (index) => invitationMarkup(p, language, index)
            : undefined,
      });
      return;
    }
    dialog.dataset.view = "preview";
    $("#dialog-content").innerHTML =
      `<div class="design-preview"><div class="preview-art"><img src="${escapeHTML(p.image)}" alt="${escapeHTML(p.name)}"></div><div class="preview-copy">${copy}</div></div>`;
    if (!dialog.open) dialog.showModal();
    scope.motion.enter($("#dialog-content"), "dialog");
    document.body.classList.add("dialog-open");
    $(".dialog-close").focus({ preventScroll: true });
  }

  const invitationDrafts = new Map();
  const draftFields = [
    "kicker",
    "heading",
    "date",
    "time",
    "place",
    "closing",
    "age",
  ];
  function invitationDraftKey(id, language) {
    return `vizha-invitation-draft-v1:${id}:${language}`;
  }
  function readInvitationDraft(id, language) {
    const key = invitationDraftKey(id, language);
    if (invitationDrafts.has(key)) return invitationDrafts.get(key);
    try {
      const raw = JSON.parse(localStorage.getItem(key));
      if (!raw || typeof raw !== "object") return null;
      const draft = {};
      for (const field of draftFields)
        if (typeof raw[field] === "string")
          draft[field] = raw[field].slice(0, 2000);
      if (
        Array.isArray(raw.people) &&
        raw.people.length > 0 &&
        raw.people.length <= 2 &&
        raw.people.every((name) => typeof name === "string")
      )
        draft.people = raw.people.map((name) => name.slice(0, 180));
      for (const field of ["detailLabels", "templateValues"]) {
        const values = raw[field];
        if (!values || typeof values !== "object" || Array.isArray(values))
          continue;
        draft[field] = Object.fromEntries(
          Object.entries(values)
            .filter(
              ([key, value]) =>
                /^[\w:.-]{1,160}$/u.test(key) && typeof value === "string",
            )
            .slice(0, 100)
            .map(([key, value]) => [key, value.slice(0, 2000)]),
        );
      }
      invitationDrafts.set(key, draft);
      return draft;
    } catch {
      return null;
    }
  }
  function writeInvitationDraft(id, language, value) {
    const key = invitationDraftKey(id, language);
    const draft = {};
    for (const field of draftFields)
      if (typeof value?.[field] === "string")
        draft[field] = value[field].slice(0, 2000);
    if (
      Array.isArray(value?.people) &&
      value.people.length > 0 &&
      value.people.length <= 2
    )
      draft.people = value.people.map((name) =>
        typeof name === "string" ? name.slice(0, 180) : "",
      );
    for (const field of ["detailLabels", "templateValues"]) {
      const values = value?.[field];
      if (!values || typeof values !== "object" || Array.isArray(values))
        continue;
      draft[field] = Object.fromEntries(
        Object.entries(values)
          .filter(
            ([key, text]) =>
              /^[\w:.-]{1,160}$/u.test(key) && typeof text === "string",
          )
          .slice(0, 100)
          .map(([key, text]) => [key, text.slice(0, 2000)]),
      );
    }
    invitationDrafts.set(key, draft);
    try {
      localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      // Keep the live in-memory draft if browser storage is unavailable.
    }
  }
  function showPersonalize(p, language) {
    if (!p) return;
    previewRequest++;
    language = language || previewLanguages.get(p.id) || designLanguage(p);
    if (p.languages && !p.languages.includes(language))
      language = p.languages[0];
    quickEditor.open(p, language);
  }
  function fitEditorWording(card = $("#editor-art .live-invitation")) {
    const overflow = fitInvitationWording(card);
    if ($("#editor-fit"))
      $("#editor-fit").textContent = overflow
        ? "Some wording is too long for this design. Shorten it or adjust the layout in the studio."
        : "";
  }
  const quickEditor = initializeQuickEditor(scope, services, {
    products,
    escapeHTML,
    formatPrice: (amount) => formatPrice({ price: amount }),
    fit: fitEditorWording,
    initialWording: featuredWording,
    invitationDialog,
    readDraft: readInvitationDraft,
    writeDraft: writeInvitationDraft,
    onBack: (product, language) => showPreview(product, undefined, language),
  });
  services.VizhaPersonalization = quickEditor;
  scope.listen(document, "click", (event) => {
    const button = event.target.closest("[data-personalize]");
    if (!button) return;
    const id = Number(button.dataset.personalize);
    // Cart previews use the authenticated item even when the catalogue is empty.
    const preview = invitationDialog.product;
    showPersonalize(
      dialog.contains(button) && preview?.id === id ? preview : byId.get(id),
      button.dataset.personalizeLanguage || dialog.dataset.invitationLanguage,
    );
  });
  function switchPreviewLanguage(language) {
    if (dialog.dataset.invitationLanguage === language) return;
    const current = products.find(
      (p) => String(p.id) === dialog.dataset.productId,
    );
    if (!current || !services.InvitationPreview.languages.includes(language))
      return;
    showPreview(
      current,
      `${locale.labels[language]} wording · Each language keeps its own draft.`,
      language,
      true,
    );
  }
  scope.listen(document, "click", (event) => {
    const tab = event.target.closest("[data-preview-language]");
    if (tab) switchPreviewLanguage(tab.dataset.previewLanguage);
  });
  scope.listen(document, "keydown", (event) => {
    const tab = event.target.closest("[data-preview-language]");
    if (!tab) return;
    const tabs = [
      ...$(".preview-language-tabs").querySelectorAll("[role=tab]"),
    ];
    const index = tabs.indexOf(tab);
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % tabs.length
        : event.key === "ArrowLeft"
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    switchPreviewLanguage(tabs[next].dataset.previewLanguage);
  });
  scope.listen(
    document,
    "error",
    (event) => {
      if (!event.target.matches?.(".invitation-background")) return;
      event.target.hidden = true;
      event.target
        .closest(".live-invitation")
        .querySelector(".invitation-art-error").hidden = false;
    },
    true,
  );
  function showInfo(view) {
    cancelPreview();
    if (view === "cart") {
      quickEditor.cart();
      return;
    }
    if (view === "language") {
      showLanguageSettings();
      return;
    }
    if (view === "account") {
      scope.navigate("/account/", false);
      return;
    }
    if (view === "formats") {
      const formats = [
        [
          "E-invitation cards",
          "A single-image invitation for a clear, familiar announcement.",
          `${products.length} original image designs · Filter by occasion and language`,
          "digital",
          "Browse image designs",
        ],
        [
          "Video invites",
          "An invitation film for couples who want their announcement to tell a story.",
          "Choose this for a celebration in motion",
          "videos",
          "Explore video styles",
        ],
        [
          "Web invites",
          "A website that brings your story and celebration details together in one link.",
          "Choose this for an organised home for your celebration",
          "web-invites",
          "Explore website styles",
        ],
        [
          "3D video invites",
          "A cinematic invitation film set in a three-dimensional world.",
          "Choose this for a 3D film your guests watch",
          "video-3d",
          "Explore 3D video styles",
        ],
        [
          "3D walk-in invitations",
          "An immersive invitation world for your guests to explore.",
          "Choose this for an interactive sense of place",
          "walk-in",
          "Explore walk-in themes",
        ],
      ];
      dialog.dataset.view = "info";
      $("#dialog-content").innerHTML =
        `<div class="format-comparison"><span class="eyebrow">FIVE WAYS TO BEGIN BEAUTIFULLY</span><h2 id="dialog-title">Which invitation is right for you?</h2><p>Choose how you would like your guests to receive your invitation. You can explore every format before deciding.</p><div class="comparison-grid">${formats.map(([name, copy, status, section, action]) => `<article><h3>${name}</h3><p>${copy}</p><small>${status}</small><a href="#${section}" data-close>${action} ${icon("arrow")}</a></article>`).join("")}</div></div>`;
      if (!dialog.open) dialog.showModal();
      scope.motion.enter($("#dialog-content"), "dialog");
      document.body.classList.add("dialog-open");
      return;
    }
    if (view === "videos") {
      scope.navigate("/video-invitations/", false);
      return;
    }
    const messages = {
      printed: [
        "Something worth keeping.",
        "Printed cards are planned for a future launch. Explore the digital collection for now; printing, delivery and physical orders are not available on this preview.",
      ],
      "video-3d": [
        "3D video invitations",
        "A cinematic invitation film with three-dimensional settings. This homepage currently showcases our e-invitation card collection.",
      ],
      "web-invites": [
        "Web invitations",
        "Your story and celebration details together in one invitation website. This homepage currently showcases our e-invitation card collection.",
      ],
      "walk-in": [
        "3D walk-in invitations",
        "An invitation world your guests can explore. This homepage currently showcases our e-invitation card collection.",
      ],
      "how-it-works": [
        "Find an invitation that feels like you.",
        "Choose an occasion, language or design theme. Open a full preview and switch the invitation language. Select Personalize to edit names, wording and event details with a live preview. Your drafts and favourites stay in this browser.",
      ],
      questions: [
        "A little clarity before you choose.",
        "Preview the designs in six languages and save your favourites without an account. Saved designs stay in this browser. Personalize the wording and save a draft in this browser. Online checkout is not enabled yet.",
      ],
      about: [
        "Rooted in our traditions.",
        "Vizha Invites is an invitation boutique with South Indian roots, made for families celebrating across India. From weddings and engagements to Seemantham and housewarming, explore original designs that feel close to home.",
      ],
      privacy: [
        "Your preferences stay with you.",
        "Saved designs, your chosen language and an optional state suggestion are stored in this browser. State suggestions are used for up to seven days. Precise coordinates are used only for the state lookup and are not saved or sent to a geocoding service. No account is needed.",
      ],
    };
    const [title, copy] = messages[view] || messages.about;
    dialog.dataset.view = "info";
    $("#dialog-content").innerHTML =
      `<div class="dialog-empty">${icon("lotus")}<h2 id="dialog-title">${title}</h2><p>${copy}</p><a class="button button-primary" href="#collection" data-close>Explore the collection ${icon("arrow")}</a></div>`;
    if (!dialog.open) dialog.showModal();
    scope.motion.enter($("#dialog-content"), "dialog");
    document.body.classList.add("dialog-open");
  }
  function emptyState(
    title,
    copy,
    action = '<button class="button button-outline" data-reset>Clear filters</button>',
  ) {
    return `<div class="empty-state"><h3>${title}</h3><p>${copy}</p>${action}</div>`;
  }
  function updateLanguagePriority() {
    if (!$("#language-priority-title")) return;
    const context = locale.context();
    const label = locale.labels[context.language];
    $("#language-priority-title").textContent =
      context.language === "all"
        ? "Every language, equally welcome."
        : `${label} invitations, shown first.`;
    $("#language-priority-copy").textContent =
      context.source === "choice"
        ? `Your choice${context.state ? ` · ${context.state}` : ""}. You can switch anytime.`
        : context.state
          ? `${context.state} · ${context.language === "all" ? "Choose the language you prefer." : "A state-based suggestion. All other languages are still available."}`
          : context.source === "browser"
            ? "Suggested from your browser language. You can switch anytime."
            : "Use your location or choose a state to find a language that feels like home.";
  }
  function showLanguageSettings() {
    cancelPreview();
    languageReturnProduct =
      dialog.open && dialog.dataset.view === "preview"
        ? products.find((p) => String(p.id) === dialog.dataset.productId)
        : null;
    const context = locale.context();
    dialog.dataset.view = "language";
    $("#dialog-content").innerHTML =
      `<div class="language-settings"><span class="eyebrow">YOUR PLACE. YOUR LANGUAGE.</span><h2 id="dialog-title">Make yourself at home.</h2><p>We can suggest a language from your state. Your own choice always comes first.</p><div class="locate-box"><div>${icon("pin")}<span><strong>Find my state</strong><small>Allow location access when your browser asks.</small></span></div><button type="button" class="button button-outline" id="locate-state">Use my location ${icon("arrow")}</button><small>Your coordinates stay in this browser. We only remember the state suggestion.</small></div><form id="language-settings-form"><label for="visitor-state">State / union territory <span>optional</span></label><select id="visitor-state"><option value="">Choose your state</option>${locale.states.map((state) => `<option${state === context.state ? " selected" : ""}>${state}</option>`).join("")}</select><p class="state-suggestion" id="state-suggestion"></p><label for="preferred-invitation-language">Invitation language</label><select id="preferred-invitation-language">${languageOptions(catalogueLanguage(), false)}</select><p class="language-choice-note">All designs use this language. You can switch to another language inside any invitation preview.</p><button type="submit" class="button button-primary">Apply preference ${icon("arrow")}</button></form><p class="location-status" id="location-status" role="status" aria-live="polite"></p>${languageReturnProduct ? '<button class="text-link" data-back-to-preview>Back to invitation preview</button>' : ""}<details class="location-details"><summary>About location suggestions</summary><p>State-level suggestions can be approximate, especially near borders. Location is optional; you can always choose a language yourself. No district or address is collected.</p><p>Boundary data: <a href="https://www.geoboundaries.org/" target="_blank" rel="noopener noreferrer">geoBoundaries</a> / DataMeet India community / Election Commission of India. Simplified for this lookup. <a href="https://creativecommons.org/licenses/by/2.5/in/" target="_blank" rel="noopener noreferrer">CC BY 2.5 IN</a>.</p></details></div>`;
    updateStateSuggestion();
    if (!dialog.open) dialog.showModal();
    scope.motion.enter($("#dialog-content"), "dialog");
    document.body.classList.add("dialog-open");
    $(".dialog-close").focus();
  }
  function updateStateSuggestion() {
    const state = $("#visitor-state").value;
    const suggested = locale.stateLanguages[state];
    $("#state-suggestion").textContent = !state
      ? "Or choose a language directly below."
      : suggested
        ? `${locale.labels[suggested]} is suggested for ${state}.`
        : "Choose the language you prefer from our available collections.";
  }
  scope.listen(document, "change", (event) => {
    if (event.target.id === "visitor-state") {
      updateStateSuggestion();
      if (locale.context().source !== "choice")
        $("#preferred-invitation-language").value =
          locale.stateLanguages[event.target.value] || catalogueLanguage();
    }
  });
  scope.listen(document, "submit", (event) => {
    if (event.target.id !== "language-settings-form") return;
    event.preventDefault();
    const state = $("#visitor-state").value;
    if (state) locale.chooseState(state);
    else locale.clearState();
    const language = $("#preferred-invitation-language").value;
    const stored = locale.choose(language);
    renderProducts();
    if (languageReturnProduct) {
      const selected = catalogueLanguage();
      showPreview(
        languageReturnProduct,
        `Previewing this invitation in ${locale.labels[selected]}.`,
        selected,
        true,
      );
      languageReturnProduct = null;
    } else {
      dialog.close();
      (
        $(".language-personalisation [data-info]") || $(".site-header .brand")
      ).focus();
    }
    notify(
      stored
        ? "Language preference updated."
        : "Preference kept for this visit. Browser storage is unavailable.",
      stored ? "info" : "error",
    );
  });
  scope.listen(document, "click", async (event) => {
    if (
      event.target.closest("[data-back-to-preview]") &&
      languageReturnProduct
    ) {
      showPreview(languageReturnProduct);
      languageReturnProduct = null;
    }
    const button = event.target.closest("#locate-state");
    if (!button) return;
    button.disabled = true;
    button.textContent = "Finding your state…";
    const status = $("#location-status");
    const draftState = $("#visitor-state").value;
    const draftLanguage = $("#preferred-invitation-language").value;
    status.textContent = "Waiting for your browser’s location permission…";
    const result = await locale.locate();
    if (!button.isConnected) return;
    button.disabled = false;
    button.innerHTML = `Use my location ${icon("arrow")}`;
    if (result.error) {
      status.textContent = result.error;
      notify(result.error, "error");
      return;
    }
    const draftChanged =
      $("#visitor-state").value !== draftState ||
      $("#preferred-invitation-language").value !== draftLanguage;
    if (!draftChanged) $("#visitor-state").value = result.state;
    updateStateSuggestion();
    if (!result.keptChoice && !draftChanged)
      $("#preferred-invitation-language").value = catalogueLanguage();
    status.textContent = `Your approximate state is ${result.state}.${draftChanged ? " Your selection below has been kept." : result.keptChoice ? " Your chosen language has been kept." : result.language === "all" ? " Choose your preferred language below." : ` All invitation previews now use ${locale.labels[result.language]}.`}${result.stored ? "" : " This suggestion is only kept for this visit."}`;
  });
  scope.listen(window, "invitation-language-change", () => {
    previewLanguages.clear();
    updateLanguagePriority();
    renderProducts();
  });
  function renderProducts() {
    if (!isHome && !$("#product-grid")) return;
    if (isHome) {
      renderFeaturedRail();
      return;
    }
    const language = catalogueLanguage();
    const celebrations = [
      "birthday",
      "ear-piercing",
      "housewarming",
      "naming",
      "baby-shower",
      "manjal-neerattu-vizha",
    ];
    let selected = products.filter(
      (p) =>
        currentFilter === "all" ||
        (currentFilter === "celebrations"
          ? p.categories.some((c) => celebrations.includes(c))
          : p.categories.includes(currentFilter)),
    );
    selected = selected.filter(
      (p) => currentTheme === "all" || p.collection === currentTheme,
    );
    const query = ($("#catalogue-search")?.value || "").trim();
    const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length)
      selected = selected.filter((p) => {
        const text = searchText(p, true);
        return terms.every((term) => text.includes(term));
      });
    const themeLabel = $("#theme-filter-value");
    if (themeLabel) themeLabel.textContent = designThemes[currentTheme];
    const sort = $("#catalogue-sort")?.value || "newest";
    if (sort === "price-low" || sort === "price-high")
      selected.sort((a, b) => {
        const aPrice = Number.isFinite(a.price) ? a.price : null,
          bPrice = Number.isFinite(b.price) ? b.price : null;
        if (aPrice === null) return bPrice === null ? 0 : 1;
        if (bPrice === null) return -1;
        return sort === "price-low" ? aPrice - bPrice : bPrice - aPrice;
      });
    const grid = $("#product-grid");
    let changed;
    if (selected.length) {
      const cards = selected.map((product, index) => {
        let cached = cardNodes.get(product.id);
        if (!cached || cached.product !== product) {
          const template = document.createElement("template");
          template.innerHTML = catalogueCardMarkup(product, index);
          cached = { element: template.content.firstElementChild, product };
          cardNodes.set(product.id, cached);
        }
        const image = cached.element.querySelector("img");
        const loading = index === 0 ? "eager" : "lazy";
        if (image.loading !== loading) image.loading = loading;
        return cached.element;
      });
      const existing = grid.children.length;
      const appendOnly =
        cards.length >= existing &&
        cards.every(
          (card, index) => index >= existing || grid.children[index] === card,
        );
      changed = !appendOnly;
      if (!appendOnly) grid.replaceChildren(...cards);
      else if (cards.length > existing) grid.append(...cards.slice(existing));
      lastMarkup.delete(grid);
      refreshSaved();
    } else {
      changed = replaceChangedMarkup(
        grid,
        !products.length
          ? emptyCatalogueMarkup
          : !products.some((p) => matchesOccasion(p, currentFilter))
            ? emptyState(
                `${escapeHTML(occasionLabels[currentFilter] || "These")} designs are on their way.`,
                "Meanwhile, explore our other invitations.",
                `<button class="button button-outline" data-reset>Browse all ${products.length} designs</button>`,
              )
            : emptyState(
                "Let’s find another match.",
                "Try another occasion or language to find your invitation.",
              ),
      );
    }
    if (changed && catalogueRendered) scope.motion.enter(grid, "catalogue");
    catalogueRendered = true;
    scope
      .querySelectorAll("[data-catalogue-count]")
      .forEach((label) => (label.textContent = products.length));
    const languageLabel = locale.labels[language] || "All languages";
    $("#collection-summary").textContent =
      `${selected.length} invitation${selected.length === 1 ? "" : "s"}${query ? ` for “${query}”` : ""}${currentFilter !== "all" ? ` · ${occasionLabels[currentFilter] || currentFilter}` : ""}${language !== "all" ? ` · ${languageLabel}` : ""}${currentTheme !== "all" ? ` · ${designThemes[currentTheme]}` : ""}`;
    const clearFilters = $("[data-clear-filters]");
    if (clearFilters)
      clearFilters.hidden =
        currentFilter === "all" && currentTheme === "all" && !query;
    scope.querySelectorAll("[data-collection-count]").forEach((label) => {
      label.textContent = products.filter((p) =>
        matchesOccasion(p, label.dataset.collectionCount),
      ).length;
    });
    updateTabIndicator();
    scope.querySelectorAll("[data-occasion-count]").forEach((label) => {
      const count = products.filter((p) =>
        p.categories.includes(label.dataset.occasionCount),
      ).length;
      label.textContent = count
        ? `${count} design${count === 1 ? "" : "s"}`
        : "Coming soon";
    });
    const navigationState = {
      filter: currentFilter,
      theme: currentTheme,
      query: $("#catalogue-search")?.value || "",
      sort: $("#catalogue-sort")?.value || "newest",
    };
    try {
      if (
        JSON.stringify(history.state?.vizhaCatalogue) !==
        JSON.stringify(navigationState)
      )
        history.replaceState(
          {
            ...history.state,
            vizhaCatalogue: navigationState,
          },
          "",
        );
    } catch {}
  }
  const celebrationOccasions = [
    "birthday",
    "ear-piercing",
    "housewarming",
    "naming",
    "baby-shower",
    "manjal-neerattu-vizha",
  ];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let railItems = [],
    railActive = 0,
    railTotal = 0,
    railHref = "/e-invitations/",
    railLabel = "";
  let railRendered = false;
  const featuredPreviews =
    isHome && $("#featured-rail")
      ? initializeFeaturedPreviews(scope, services, {
          icon,
          siteLanguage,
          refresh: renderFeaturedRail,
        })
      : null;
  function matchesOccasion(p, occasion) {
    if (occasion === "all") return true;
    if (occasion === "celebrations")
      return p.categories.some((c) => celebrationOccasions.includes(c));
    return p.categories.includes(occasion);
  }
  function renderFeaturedRail() {
    const rail = $("#featured-rail");
    if (!rail) return;
    const occasionProducts = products.filter((p) =>
      matchesOccasion(p, homeOccasion),
    );
    const selectedLanguage = featuredPreviews?.selectedLanguage;
    const matching =
      featuredPreviews?.order(occasionProducts, homeOccasion) ??
      occasionProducts;
    const available = designsInLanguage(products, selectedLanguage);
    railItems = selectedLanguage ? matching : matching.slice(0, 10);
    railTotal = matching.length;
    railLabel = featuredText.designs(railTotal, homeOccasion);
    railHref = `/e-invitations/${homeOccasion === "all" ? "" : `?occasion=${homeOccasion}`}`;
    scope
      .querySelectorAll("[data-home-occasion]")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.homeOccasion === homeOccasion),
        ),
      );
    updateFeaturedTabs();
    scope
      .querySelectorAll("[data-occasion-total]")
      .forEach(
        (label) =>
          (label.textContent = available.filter((p) =>
            matchesOccasion(p, label.dataset.occasionTotal),
          ).length),
      );
    const seeAll = $("#featured-see-all");
    seeAll.style.display = selectedLanguage ? "none" : "";
    seeAll.href = railHref;
    seeAll.querySelector("span").innerHTML =
      `${escapeHTML(featuredText.seeAll)}<span class="fs-see-all-more">${escapeHTML(featuredText.seeAllCount(railLabel))}</span>`;
    seeAll.setAttribute(
      "aria-label",
      `${featuredText.seeAll}${featuredText.seeAllCount(railLabel)}`,
    );
    const extras = matching
      .slice(railItems.length, railItems.length + 3)
      .concat(railItems.slice(0, 3))
      .slice(0, 3);
    if (!matching.length) {
      replaceChangedMarkup(
        rail,
        selectedLanguage
          ? ""
          : `<li class="fs-slide">${emptyCatalogueMarkup}</li>`,
      );
      $("[data-rail-prev]").disabled = true;
      $("[data-rail-next]").disabled = true;
      $("#featured-position").textContent = featuredText.noInvitations;
      $("#home-results").textContent = featuredText.noInvitations;
      featuredPreviews?.update([]);
      railRendered = true;
      return;
    }
    let markup = railItems
      .map((p, i) => {
        const language = featuredPreviews?.language(p) || p.language || "ta";
        const image = assetURL(
          p.images?.[language] || p.originalImage || p.image,
        );
        return `<li class="fs-slide" data-index="${i}"><button type="button" class="fs-card" data-rail-open="${p.id}" data-card-language="${escapeHTML(language)}" aria-label="${formatPrice(p)} ${escapeHTML(featuredText.preview)} ${escapeHTML(p.name)}, ${escapeHTML(occasionLabels[p.categories?.[0]] || "Celebration")}, ${escapeHTML(locale.labels[language] || p.languageLabel)}"><span class="fs-artwork"><img ${responsiveImageAttributes(image, 600, 900, "(max-width: 560px) 70vw, 280px", true)} alt="" width="600" height="900" loading="lazy" fetchpriority="low" decoding="async"></span></button></li>`;
      })
      .join("");
    if (!selectedLanguage)
      markup += `<li class="fs-slide fs-slide-end" data-index="${railItems.length}"><a class="fs-card fs-card-end" href="${railHref}"><span class="fs-end-stack" aria-hidden="true">${extras.map((p) => `<img ${responsiveImageAttributes(p.image, 600, 900, "120px", true)} alt="" loading="lazy" fetchpriority="low" decoding="async">`).join("")}</span><strong>${escapeHTML(railLabel)}</strong><span>${escapeHTML(featuredText.endHint)}</span><span class="fs-end-cta">${escapeHTML(featuredText.explore)} ${icon("arrow")}</span></a></li>`;
    if (replaceChangedMarkup(rail, markup)) {
      railActive = -1;
      goToSlide(0, true);
      if (railRendered) scope.motion.enter(rail);
    }
    featuredPreviews?.update(railItems);
    railRendered = true;
  }
  function slideOffset(index) {
    const rail = $("#featured-rail"),
      slide = rail.children[index];
    return slide ? slide.offsetLeft - rail.children[0].offsetLeft : 0;
  }
  function goToSlide(index, instant = false) {
    const rail = $("#featured-rail");
    if (!rail || !rail.children.length) return;
    index = Math.max(0, Math.min(rail.children.length - 1, index));
    rail.scrollTo({
      left: slideOffset(index),
      behavior: instant || reduceMotion.matches ? "instant" : "smooth",
    });
    if (instant) updateRail();
  }
  function updateRail() {
    const rail = $("#featured-rail");
    if (!rail || !rail.children.length) return;
    if (!railItems.length) return;
    const start = rail.scrollLeft,
      width = rail.clientWidth,
      end = rail.scrollWidth - width;
    // Slides are ordered horizontally. Seek to the first visible edge,
    // then measure just the visible slides and their immediate neighbours.
    const slides = rail.children;
    const origin = slides[0].offsetLeft;
    let low = 0,
      high = slides.length - 1;
    while (low < high) {
      const mid = (low + high) >>> 1;
      const slide = slides[mid];
      if (slide.offsetLeft - origin + slide.offsetWidth <= start + 4)
        low = mid + 1;
      else high = mid;
    }
    const first = low;
    let last = first,
      nearest = first,
      best = Infinity;
    for (let i = Math.max(0, first - 1); i < slides.length; i++) {
      const left = slides[i].offsetLeft - origin;
      const distance = Math.abs(left - start);
      if (distance < best) {
        best = distance;
        nearest = i;
      }
      if (left >= start + width - 4) break;
      last = Math.max(last, i);
    }
    const label =
      first >= railItems.length
        ? featuredText.fullCollection
        : featuredText.position(
            first + 1,
            Math.min(last + 1, railItems.length),
            railItems.length,
          );
    $("[data-rail-prev]").disabled = start <= 2;
    $("[data-rail-next]").disabled = start >= end - 2;
    railActive = nearest;
    if ($("#featured-position").textContent !== label) {
      $("#featured-position").textContent = label;
      $("#home-results").textContent = label;
    }
  }
  function updateTabsFade() {
    const tabs = $(".fs-tabs");
    if (!tabs) return;
    const end = tabs.scrollWidth - tabs.clientWidth,
      left = tabs.scrollLeft,
      overflow = end > 2;
    tabs.classList.toggle("fade-end", overflow && left < end - 2);
    tabs.classList.toggle("fade-start", overflow && left > 2);
  }
  if (isHome) {
    const rail = $("#featured-rail");
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = scope.requestAnimationFrame(() => {
        frame = 0;
        updateRail();
      });
    };
    scope.listen(rail, "scroll", schedule, {
      passive: true,
    });
    let railWidth = innerWidth;
    scope.listen(window, "resize", () => {
      if (innerWidth === railWidth) return;
      railWidth = innerWidth;
      if (railActive >= 0) goToSlide(railActive, true);
      updateTabsFade();
    });
    scope.listen(scope.querySelector("[data-rail-prev]"), "click", () =>
      goToSlide(railActive - 1),
    );
    scope.listen(scope.querySelector("[data-rail-next]"), "click", () =>
      goToSlide(railActive + 1),
    );
    scope.listen(rail, "keydown", (event) => {
      const moves = {
        ArrowLeft: railActive - 1,
        ArrowRight: railActive + 1,
        Home: 0,
        End: rail.children.length - 1,
      };
      if (event.key in moves) {
        event.preventDefault();
        goToSlide(moves[event.key]);
      }
    });
    scope.listen(rail, "focusin", (event) => {
      const slide = event.target.closest(".fs-slide");
      if (
        slide &&
        event.target.matches(":focus-visible") &&
        Number(slide.dataset.index) !== railActive
      )
        goToSlide(Number(slide.dataset.index));
    });
    scope.listen(
      rail,
      "click",
      (event) => {
        if (dragMoved) {
          event.preventDefault();
          event.stopPropagation();
          dragMoved = false;
          return;
        }
        const slide = event.target.closest(".fs-slide");
        if (!slide) return;
        const card = event.target.closest("[data-rail-open]");
        if (card)
          showPreview(
            byId.get(Number(card.dataset.railOpen)),
            undefined,
            card.dataset.cardLanguage,
            false,
            card,
          );
      },
      true,
    );
    let drag = null,
      dragMoved = false;
    scope.listen(rail, "pointerdown", (event) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      drag = {
        x: event.clientX,
        left: rail.scrollLeft,
        id: event.pointerId,
      };
      dragMoved = false;
    });
    scope.listen(rail, "pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      if (!dragMoved && Math.abs(dx) < 6) return;
      if (!dragMoved) {
        dragMoved = true;
        rail.setPointerCapture(drag.id);
        rail.classList.add("is-dragging");
      }
      rail.scrollLeft = drag.left - dx;
    });
    const endDrag = () => {
      if (!drag) return;
      drag = null;
      if (!dragMoved) return;
      rail.classList.remove("is-dragging");
      updateRail();
      goToSlide(railActive);
    };
    scope.listen(rail, "pointerup", endDrag);
    scope.listen(rail, "pointercancel", endDrag);
    scope.listen(rail, "dragstart", (event) => event.preventDefault());
    const tabs = $(".fs-tabs");
    scope.listen(tabs, "scroll", updateTabsFade, {
      passive: true,
    });
    scope.listen(tabs, "click", (event) => {
      const tab = event.target.closest("button");
      if (tab)
        tab.scrollIntoView({
          inline: "nearest",
          block: "nearest",
          behavior: reduceMotion.matches ? "instant" : "smooth",
        });
    });
    updateTabsFade();
  }
  function refreshSaved() {
    scope.querySelectorAll("[data-save]").forEach((button) => {
      const id = Number(button.dataset.save);
      button.setAttribute("aria-pressed", String(saved.has(id)));
      const p = byId.get(id);
      if (p && !button.classList.contains("sv-remove"))
        button.setAttribute(
          "aria-label",
          `${saved.has(id) ? "Unsave" : "Save"} ${p.name}`,
        );
      if (button.classList.contains("fs-save"))
        button.querySelector("span").textContent = saved.has(id)
          ? "Saved"
          : "Save";
      if (button.closest(".preview-copy"))
        button.querySelector("span").textContent = saved.has(id)
          ? "Saved"
          : "Save";
    });
    scope
      .querySelectorAll(".saved-count,[data-saved-count]")
      .forEach((badge) => {
        badge.textContent = saved.size;
        badge.hidden = !saved.size;
      });
    scope.querySelectorAll('[data-open="saved"]').forEach((button) => {
      const label =
        (button.querySelector(".sidebar-action-label") || button).textContent
          .replace(/\s+/g, " ")
          .trim() || "Saved invitations";
      button.setAttribute(
        "aria-label",
        `${label}${saved.size ? `, ${saved.size} saved` : ""}`,
      );
    });
  }
  function notify(message, tone = "info") {
    showNotification(message, tone);
  }
  function openDialog(view) {
    cancelPreview();
    dialog.dataset.view = view;
    if (
      needsCatalogue &&
      !products.length &&
      (view === "search" || (view === "saved" && saved.size))
    )
      void loadCatalogue(false);
    if (view === "search") {
      searchLimit = 12;
      $("#dialog-content").innerHTML =
        `<div class="dialog-content-panel sx-panel"><h2 id="dialog-title">Find an invitation</h2><label class="search-field sx-field">${icon("search")}<input id="invitation-search" type="search" placeholder="Wedding, Tamil, Seemantham…" aria-label="Search invitation designs" autocomplete="off"></label><div class="sx-chips" role="group" aria-label="Quick searches"><button type="button" data-search-chip="wedding" aria-pressed="false">Wedding</button><button type="button" data-search-chip="engagement" aria-pressed="false">Engagement</button><button type="button" data-search-chip="birthday" aria-pressed="false">Birthday</button><button type="button" data-search-chip="housewarming" aria-pressed="false">Housewarming</button><button type="button" data-search-chip="baby shower" aria-pressed="false">Baby shower</button><button type="button" data-search-chip="tamil" aria-pressed="false">Tamil</button><button type="button" data-search-chip="telugu" aria-pressed="false">Telugu</button><button type="button" data-search-chip="hindi" aria-pressed="false">Hindi</button><button type="button" data-search-chip="english" aria-pressed="false">English</button></div><div class="sx-body"></div><p class="fs-sr" id="sx-status" role="status" aria-live="polite"></p></div>`;
      scope.cancelAnimationFrame(searchFrame);
      renderSearch();
    } else if (view === "saved") renderSaved();
    if (!dialog.open) dialog.showModal();
    scope.motion.enter($("#dialog-content"), "dialog");
    document.body.classList.add("dialog-open");
    if (view === "search") $("#invitation-search").focus();
  }
  let searchLimit = 12;
  let searchFrame = 0;
  scope.listen($("#dialog-content"), "input", (event) => {
    if (
      dialog.dataset.view !== "search" ||
      !event.target.matches("#invitation-search")
    )
      return;
    searchLimit = 12;
    scope.cancelAnimationFrame(searchFrame);
    searchFrame = scope.requestAnimationFrame(() => {
      if (dialog.open && dialog.dataset.view === "search") renderSearch();
    });
  });
  scope.listen($("#dialog-content"), "click", (event) => {
    if (dialog.dataset.view !== "search") return;
    const chip = event.target.closest("[data-search-chip],[data-search-term]");
    const input = $("#invitation-search");
    if (chip) {
      const term = chip.dataset.searchChip || chip.dataset.searchTerm;
      input.value = input.value.trim().toLocaleLowerCase() === term ? "" : term;
      searchLimit = 12;
      renderSearch();
      const box = $(".sx-panel").closest("dialog");
      if (box) box.scrollTop = 0;
      return;
    }
    if (event.target.closest("[data-search-more]")) {
      searchLimit += 12;
      renderSearch();
      return;
    }
    if (event.target.closest("[data-search-clear]")) {
      input.value = "";
      searchLimit = 12;
      renderSearch();
      input.focus();
    }
  });
  function compactCard(p) {
    const name = escapeHTML(p.name);
    const occasion = escapeHTML(
      occasionLabels[p.categories?.[0]] || "Celebration",
    );
    const price =
      typeof p.price === "number" && Number.isFinite(p.price) && p.price >= 0
        ? priceFormatter.format(p.price).replace(/\.00$/, "")
        : "Coming soon";
    return `<li class="sx-card"><button type="button" class="sx-open" data-preview="${p.id}" aria-label="Preview ${name}, ${occasion}, ${escapeHTML(p.languageLabel)}, ${price}"><span class="sx-art"><img src="${escapeHTML(p.image)}" alt="" width="600" height="900" loading="lazy" decoding="async"></span><span class="sx-info"><span class="sx-name">${name}</span><span class="sx-meta"><span>${occasion} · ${escapeHTML(p.languageLabel)}</span><b>${price}</b></span></span></button><button type="button" class="sx-save save-button" data-save="${p.id}" aria-pressed="${saved.has(p.id)}" aria-label="${saved.has(p.id) ? "Unsave" : "Save"} ${name}">${icon("heart")}</button></li>`;
  }
  const searchOccasions = [
    ["wedding", "Wedding", "wedding"],
    ["engagement", "Engagement", "engagement"],
    ["birthday", "Birthday", "birthday"],
    ["housewarming", "Housewarming", "housewarming"],
    ["baby-shower", "Baby shower", "baby shower"],
    ["reception", "Reception", "reception"],
    ["naming", "Naming ceremony", "naming"],
    ["ear-piercing", "Kaathani Vizha", "ear-piercing"],
  ];
  function renderSearch() {
    const raw = $("#invitation-search").value.trim();
    const query = raw.toLocaleLowerCase();
    const terms = query.split(/\s+/).filter(Boolean);
    scope
      .querySelectorAll("[data-search-chip]")
      .forEach((chip) =>
        chip.setAttribute(
          "aria-pressed",
          String(chip.dataset.searchChip === query),
        ),
      );
    const body = $(".sx-body");
    if (!products.length && needsCatalogue) {
      body.setAttribute("aria-busy", String(loading));
      $("#sx-status").textContent = loading
        ? "Loading invitations…"
        : "The collection couldn’t load.";
      return;
    }
    body.removeAttribute("aria-busy");
    if (!raw) {
      const popular = products;
      const tiles = searchOccasions
        .map(([key, label, term]) => {
          const list = products.filter((p) => p.categories.includes(key));
          return list.length
            ? `<li><button type="button" class="sx-occ" data-search-term="${term}"><span class="sx-occ-stack" aria-hidden="true">${list
                .slice(0, 3)
                .map(
                  (p) =>
                    `<img ${responsiveImageAttributes(p.image, 600, 900, "120px", true)} alt="" loading="lazy" fetchpriority="low" decoding="async">`,
                )
                .join(
                  "",
                )}</span><span class="sx-occ-copy"><b>${label}</b><small>${list.length} design${list.length === 1 ? "" : "s"}</small></span></button></li>`
            : "";
        })
        .join("");
      body.innerHTML = `<section class="sx-block" aria-labelledby="sx-popular"><div class="sx-block-head"><h3 id="sx-popular">Popular right now</h3><button type="button" class="sx-link" data-search-term="all">See all ${products.length}</button></div><ul class="sx-results sx-row" role="list">${popular.map(compactCard).join("")}</ul></section><section class="sx-block" aria-labelledby="sx-occasions"><div class="sx-block-head"><h3 id="sx-occasions">Browse by occasion</h3></div><ul class="sx-occ-grid" role="list">${tiles}</ul></section>`;
      $("#sx-status").textContent = "";
      return;
    }
    const shown =
      query === "all"
        ? products
        : products.filter((p) => {
            const text = searchText(p);
            return terms.every((term) => text.includes(term));
          });
    const label =
      query === "all" ? `All designs` : `Results for “${escapeHTML(raw)}”`;
    body.innerHTML =
      `<div class="sx-block-head sx-results-head"><h3>${label} <span>${shown.length}</span></h3><button type="button" class="sx-link" data-search-clear>Clear</button></div>` +
      (shown.length
        ? `<ul class="sx-results sx-grid" role="list">${shown.slice(0, searchLimit).map(compactCard).join("")}</ul>`
        : `<div class="sx-empty">${emptyState("Let’s try another detail.", "No invitations found. Try an occasion, a language or a ceremony name.", '<button class="button button-outline" type="button" data-search-clear>Show popular designs</button>')}</div>`) +
      (shown.length > searchLimit
        ? `<div class="sx-more"><button type="button" class="sx-more-button" data-search-more>Show more designs <span>${shown.length - searchLimit} more</span></button></div>`
        : "");
    $("#sx-status").textContent =
      `${shown.length} design${shown.length === 1 ? "" : "s"}`;
  }
  function savedCard(p) {
    const name = escapeHTML(
      p.name === p.code ? previewTitles.get(p.code) || p.name : p.name,
    );
    const occasion = escapeHTML(
      occasionLabels[p.categories?.[0]] || "Celebration",
    );
    const price =
      typeof p.price === "number" && Number.isFinite(p.price) && p.price >= 0
        ? priceFormatter.format(p.price).replace(/\.00$/, "")
        : "Coming soon";
    const order = [
      ...new Set(
        [
          previewLanguages.get(p.id),
          p.language,
          "ta",
          "te",
          "kn",
          "ml",
          "hi",
          "en",
        ].filter(Boolean),
      ),
    ];
    const draftLanguage = order.find((language) =>
      readInvitationDraft(p.id, language),
    );
    const language = draftLanguage || order[0];
    const image = responsiveImageAttributes(
      p.image,
      600,
      900,
      "(max-width: 680px) 64px, 96px",
    );
    return `<li class="sv-card">
      <button type="button" class="sv-art" data-preview="${p.id}" aria-label="Preview ${name}">
        <img ${image} alt="" loading="lazy" decoding="async">
      </button>
      <div class="sv-info">
        <h3>${name}</h3>
        <p class="sv-meta">${occasion} · ${escapeHTML(p.languageLabel)} · ${price}</p>
        ${draftLanguage ? '<span class="is-draft">Draft saved</span>' : ""}
      </div>
      <div class="sv-actions">
        <button type="button" class="sv-ghost" data-preview="${p.id}">Preview</button>
        <button type="button" class="sv-primary" data-personalize="${p.id}" data-personalize-language="${escapeHTML(language)}">${draftLanguage ? "Continue" : "Personalise"} ${icon("arrow")}</button>
        <button type="button" class="sv-remove" data-save="${p.id}" aria-pressed="true" aria-label="Remove ${name} from your shortlist" title="Remove from favourites">${icon("heart")}</button>
      </div>
    </li>`;
  }
  async function shareShortlist() {
    const list = products.filter((p) => saved.has(p.id));
    if (!list.length) return;
    const lines = list.map(
      (p) =>
        `• ${p.name} (${occasionLabels[p.categories?.[0]] || "Celebration"}, ${p.languageLabel})`,
    );
    const text = `Our invitation shortlist from Vizha Invites:\n${lines.join("\n")}\n\nSee them here: ${location.origin}/e-invitations/`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Our invitation shortlist",
          text,
        });
        return;
      }
      await navigator.clipboard.writeText(text);
      notify("Shortlist copied. Paste it to share with family.");
    } catch (error) {
      if (error?.name !== "AbortError")
        notify("Couldn’t share right now. Please try again.", "error");
    }
  }
  scope.listen(document, "click", (event) => {
    if (event.target.closest("[data-share-shortlist]")) shareShortlist();
  });
  function renderSaved() {
    const selected = products.filter((p) => saved.has(p.id));
    if (!saved.size) {
      $("#dialog-content").innerHTML = `
        <div class="sv-empty">
          <img class="sv-empty-art" src="/assets/favourites-envelope.webp" width="576" height="576" alt="">
          <div>
            <h2 id="dialog-title">No favourites yet</h2>
            <p>Tap the heart on an invitation to save it here in this browser.</p>
          </div>
          <a class="sv-primary" href="#collection" data-close>Explore invitations ${icon("arrow")}</a>
        </div>`;
      return;
    }
    const missing = saved.size - selected.length;
    $("#dialog-content").innerHTML = `
      <div class="sv-panel">
        <div class="sv-head">
          <h2 id="dialog-title">Your shortlist <span class="sv-count">${selected.length}</span></h2>
          ${selected.length ? `<button type="button" class="sv-share" data-share-shortlist aria-label="Share shortlist">${icon("up-right")} <span>Share shortlist</span></button>` : ""}
        </div>
        <div class="sv-list">
          ${missing && !loading ? '<div class="catalogue-status">Some saved invitations are not available in this collection. <button data-retry>Reload collection</button></div>' : ""}
          <ul class="sv-grid" role="list">${selected.map(savedCard).join("")}</ul>
        </div>
        <div class="sv-foot">
          <small>${icon("heart")} Your favourites are saved in this browser.</small>
          <a class="sv-browse" href="/e-invitations/">Explore invitations ${icon("arrow")}</a>
        </div>
      </div>`;
  }
  // Every home-page occasion has its own tab. Any other occasion reached by
  // link (e.g. ?occasion=celebrations from the home rail) gets one extra tab
  // at the end; choosing another unlisted occasion reuses it.
  function showOccasionTab(value) {
    let tab = $("#tab-occasion");
    if (!tab) {
      tab = document.createElement("button");
      tab.id = "tab-occasion";
      tab.type = "button";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", "product-grid");
      tab.innerHTML =
        '<span data-tab-label></span> <span class="ec-tab-count"></span>';
      $(".filter-tabs").append(tab);
    }
    tab.dataset.filter = value;
    tab.querySelector("[data-tab-label]").textContent =
      occasionLabels[value] || value;
    tab.querySelector(".ec-tab-count").dataset.collectionCount = value;
  }
  function setFilter(value, focus = false) {
    currentFilter = value;
    if (
      value !== "all" &&
      !scope.querySelector(`[data-filter="${CSS.escape(value)}"]`)
    )
      showOccasionTab(value);
    const tabs = [...scope.querySelectorAll("[data-filter]")];
    const selectedTab =
      tabs.find((button) => button.dataset.filter === value) || $("#tab-all");
    tabs.forEach((button) => {
      const active = button === selectedTab;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      if (active && focus) button.focus();
    });
    $("#product-grid").setAttribute("aria-labelledby", selectedTab.id);
    renderProducts();
  }
  function validProduct(p) {
    return (
      p &&
      Number.isInteger(p.id) &&
      typeof p.name === "string" &&
      Array.isArray(p.categories) &&
      p.categories.every((c) => typeof c === "string") &&
      ["ta", "en", "te", "kn", "ml", "hi"].includes(p.language) &&
      typeof p.languageLabel === "string" &&
      p.url === "#collection" &&
      p.status === "active" &&
      typeof p.image === "string"
    );
  }
  async function loadCatalogue(fresh = true) {
    if (loading) return;
    loading = true;
    $("#product-grid,#featured-rail")?.setAttribute("aria-busy", "true");
    scope.querySelectorAll("[data-retry]").forEach((b) => {
      b.disabled = true;
      b.textContent = "Loading…";
    });
    try {
      const data = await fetchCatalogue(scope, undefined, { fresh });
      if (scope.disposed) return;
      if (!Array.isArray(data.products) || !data.products.every(validProduct))
        throw new Error("Invalid catalogue");
      // Continuations share the embedded first page. Keep those nodes and
      // their decoded artwork mounted, even while a filter or preview is open.
      const start = fresh ? 0 : products.length;
      if (fresh) {
        byId.clear();
        cardNodes.clear();
        products.length = 0;
      }
      for (const product of normalizeProducts(data.products.slice(start))) {
        byId.set(product.id, product);
        products.push(product);
      }
      needsCatalogue = false;
      const status = $("#catalogue-status");
      if (status) {
        status.hidden = true;
        status.innerHTML = "";
      }
    } catch {
      if (scope.disposed) return;
      if (dialog.open && dialog.dataset.view === "search")
        showNotification(
          "The collection couldn’t load. Please try again.",
          "error",
          "catalogue",
          {
            action: {
              label: "Try again",
              run: () => {
                if (!scope.disposed) void loadCatalogue();
              },
            },
          },
        );
      else if (
        $("#catalogue-status") ||
        (dialog.open && dialog.dataset.view === "saved")
      )
        notify("The collection couldn’t load. Please try again.", "error");
      const status = $("#catalogue-status");
      if (status) {
        status.hidden = false;
        status.innerHTML =
          "<span>The collection couldn’t refresh. Please try again.</span><button data-retry>Try again</button>";
      }
    } finally {
      loading = false;
      if (!scope.disposed) {
        renderProducts();
        $("#product-grid,#featured-rail")?.setAttribute("aria-busy", "false");
        refreshSaved();
        if (dialog.open && dialog.dataset.view === "search") renderSearch();
        if (dialog.open && dialog.dataset.view === "saved") renderSaved();
      }
    }
  }
  [dialog, menu].forEach((element) => {
    scope.listen(element, "close", () => {
      if (element === dialog) scope.motion.cancel("dialog");
      if (!dialog.open && !menu.open)
        document.body.classList.remove("dialog-open");
      if (element === menu)
        $(".menu-toggle")?.setAttribute("aria-expanded", "false");
    });
    scope.listen(element, "click", (event) => {
      if (event.target !== element) return;
      const rect = element.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
        element.close();
    });
  });
  let catalogueSearchTimer;
  scope.listen($("#catalogue-search"), "input", () => {
    scope.clearTimeout(catalogueSearchTimer);
    catalogueSearchTimer = scope.setTimeout(renderProducts, 150);
  });
  scope.listen($("#catalogue-sort"), "change", renderProducts);
  scope.listen($(".filter-tabs"), "keydown", (event) => {
    const tabs = [...scope.querySelectorAll("[data-filter]")];
    const current = tabs.indexOf(document.activeElement);
    if (current < 0) return;
    const next = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      setFilter(tabs[next].dataset.filter, true);
    }
  });
  scope.listen(
    document,
    "keydown",
    (event) => {
      if (event.target.closest?.(".invitation-calendar")) return;
      if (
        event.key === "Escape" &&
        !dialog.hasAttribute("data-expanded-preview") &&
        !scope.querySelector(".vz-pick.is-open") &&
        (dialog.open || menu.open)
      ) {
        event.preventDefault();
        (dialog.open ? dialog : menu).close();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (menu.open) menu.close();
        openDialog("search");
      }
    },
    true,
  );
  scope.listen(document, "click", (event) => {
    const target = event.target.closest("button,a");
    if (!target) return;
    if (
      isHome &&
      (target.hasAttribute("data-category") ||
        target.hasAttribute("data-language"))
    ) {
      event.preventDefault();
      openCollection(
        target.hasAttribute("data-category")
          ? {
              occasion: target.dataset.category,
            }
          : {
              language: target.dataset.language,
            },
      );
      return;
    }
    if (isHome && target.hasAttribute("data-reset")) {
      event.preventDefault();
      if (target.hasAttribute("data-close")) target.closest("dialog")?.close();
      $("#collection").scrollIntoView({
        behavior: motion.matches ? "instant" : "smooth",
      });
      return;
    }
    if (target.matches(".menu-toggle")) {
      menu.showModal();
      document.body.classList.add("dialog-open");
      target.setAttribute("aria-expanded", "true");
    }
    if (target.hasAttribute("data-open")) {
      event.preventDefault();
      if (menu.open) menu.close();
      openDialog(target.dataset.open);
    }
    if (target.hasAttribute("data-home-occasion")) {
      homeOccasion = target.dataset.homeOccasion;
      renderProducts();
    }
    if (target.hasAttribute("data-preview")) {
      event.preventDefault();
      showPreview(
        byId.get(Number(target.dataset.preview)),
        undefined,
        target.dataset.previewLocale,
        false,
        target.closest(".ec-card") || target,
      );
    }
    if (target.hasAttribute("data-scene")) {
      event.preventDefault();
      showPreview(scenes[target.dataset.scene]);
    }
    if (
      target.hasAttribute("data-info") &&
      !comingSoonMessage(target.dataset.info)
    ) {
      event.preventDefault();
      if (menu.open) menu.close();
      showInfo(target.dataset.info);
    }
    if (target.hasAttribute("data-category")) {
      setFilter(target.dataset.category);
      if (occasionMenu) occasionMenu.open = false;
    }
    if (target.hasAttribute("data-language")) {
      locale.choose(target.dataset.language);
      setFilter("all");
    }
    if (target.hasAttribute("data-close")) target.closest("dialog")?.close();
    if (target.closest("#menu-dialog") && target.matches("a[href]"))
      menu.close();
    if (target.hasAttribute("data-filter")) setFilter(target.dataset.filter);
    if (target.hasAttribute("data-clear-filters")) {
      currentTheme = "all";
      if ($("#catalogue-search")) $("#catalogue-search").value = "";
      setFilter("all", true);
    }
    if (target.hasAttribute("data-reset")) {
      currentTheme = "all";
      if ($("#catalogue-search")) $("#catalogue-search").value = "";
      setFilter("all");
      $("#collection").scrollIntoView({
        behavior: motion.matches ? "instant" : "smooth",
      });
    }
    if (target.hasAttribute("data-retry")) loadCatalogue();
    if (target.hasAttribute("data-save")) {
      const id = Number(target.dataset.save);
      if (saved.has(id)) saved.delete(id);
      else saved.add(id);
      let persisted = true;
      try {
        localStorage.setItem(storageKey, JSON.stringify([...saved]));
      } catch {
        persisted = false;
      }
      refreshSaved();
      notify(
        saved.has(id)
          ? persisted
            ? "Invitation added to your favourites."
            : "Saved for this visit. Browser storage is unavailable."
          : "Invitation removed from your favourites.",
        persisted ? "info" : "error",
      );
      if (dialog.open && dialog.dataset.view === "saved") {
        const index = [...dialog.querySelectorAll(".sv-remove")].indexOf(
          target,
        );
        const scrollTop = $(".sv-list")?.scrollTop || 0;
        renderSaved();
        const list = $(".sv-list");
        if (list) list.scrollTop = scrollTop;
        const buttons = dialog.querySelectorAll(".sv-remove");
        (
          buttons[Math.min(index, buttons.length - 1)] ||
          $(".sv-empty a") ||
          $(".dialog-close")
        ).focus();
      }
    }
  });
  const occasionMenu = $(".nav-dropdown");
  scope.listen(document, "click", (event) => {
    if (occasionMenu && !occasionMenu.contains(event.target))
      occasionMenu.open = false;
  });
  scope.listen(document, "focusin", (event) => {
    if (occasionMenu && !occasionMenu.contains(event.target))
      occasionMenu.open = false;
  });
  scope.listen(document, "keydown", (event) => {
    if (event.key === "Escape" && occasionMenu?.open) {
      occasionMenu.open = false;
      occasionMenu.querySelector("summary").focus();
    }
  });
  if ("IntersectionObserver" in window) {
    if ($(".site-header") && $(".announcement")) {
      const headerObserver = scope.observe(IntersectionObserver, ([entry]) => {
        $(".site-header").classList.toggle("is-compact", !entry.isIntersecting);
      });
      headerObserver.observe($(".announcement"));
    }
    if (!motion.matches) {
      const revealObserver = scope.observe(
        IntersectionObserver,
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-in-view");
              revealObserver.unobserve(entry.target);
            }
          });
        },
        {
          threshold: 0.05,
        },
      );
      scope.querySelectorAll("[data-reveal]").forEach((section) => {
        if (section.getBoundingClientRect().top > innerHeight)
          section.classList.add("reveal-ready");
        revealObserver.observe(section);
      });
    }
  }
  refreshSaved();
  const sectionPicker = $(".section-picker");
  const sectionLinks = [...scope.querySelectorAll("[data-section-link]")];
  const chapterIds = new Set([
    ...sectionLinks.map((a) => a.dataset.sectionLink),
    "invite-finder",
    "questions",
    "digital",
  ]);
  const chapters = [...scope.querySelectorAll("main [id]")].filter((element) =>
    chapterIds.has(element.id),
  );
  const siteHeader = $(".site-header");
  let sectionFrame, lastSection, lastHeight;
  function updateSectionLocation() {
    sectionFrame = null;
    const headerHeight = siteHeader
      ? siteHeader.getBoundingClientRect().height
      : 0;
    let current = null;
    for (const section of chapters)
      if (section.getBoundingClientRect().top <= headerHeight + 90)
        current = section.id;
    if (headerHeight !== lastHeight) {
      document.documentElement.style.setProperty(
        "--navigation-height",
        `${headerHeight}px`,
      );
      lastHeight = headerHeight;
    }
    if (current === "collection") current = "digital";
    if (lastSection === current) return;
    lastSection = current;
    for (const link of sectionLinks) {
      if (link.dataset.sectionLink === current)
        link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
    if ($(".current-section"))
      $(".current-section").textContent =
        {
          home: "Home",
          "invite-finder": "Find your invitation",
          questions: "Common questions",
        }[current] ||
        sectionLinks.find((a) => a.dataset.sectionLink === current)
          ?.textContent ||
        "All sections";
  }
  function queueSectionLocation() {
    if (!sectionFrame)
      sectionFrame = scope.requestAnimationFrame(updateSectionLocation);
  }
  scope.listen(window, "scroll", queueSectionLocation, {
    passive: true,
  });
  scope.listen(window, "resize", queueSectionLocation);
  if ("ResizeObserver" in window && siteHeader)
    scope.observe(ResizeObserver, queueSectionLocation).observe(siteHeader);
  scope.listen(document, "click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (sectionPicker && !sectionPicker.contains(event.target))
      sectionPicker.open = false;
    if (
      event.defaultPrevented ||
      !link ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const section = chapters.find(
      (s) => `#${s.id}` === link.getAttribute("href"),
    );
    if (!section) return;
    event.preventDefault();
    if (sectionPicker) sectionPicker.open = false;
    if (location.hash !== `#${section.id}`)
      history.pushState(null, "", `#${section.id}`);
    section.focus({
      preventScroll: true,
    });
    section.scrollIntoView({
      behavior: motion.matches ? "instant" : "smooth",
      block: "start",
    });
  });
  scope.listen(document, "keydown", (event) => {
    if (event.key === "Escape" && sectionPicker?.open) {
      sectionPicker.open = false;
      sectionPicker.querySelector("summary").focus();
    }
  });
  scope.listen(document, "focusin", (event) => {
    if (sectionPicker && !sectionPicker.contains(event.target))
      sectionPicker.open = false;
  });
  updateSectionLocation();
  function openRetiredSection(hash) {
    const section = hash.replace(/^#/, "");
    if (["home", "occasions", "invite-finder"].includes(section)) {
      const target =
        section === "home" || isHome
          ? $("#collection")
          : $(".collection-toolbar");
      target.scrollIntoView({
        behavior: motion.matches ? "instant" : "smooth",
        block: "start",
      });
      (section === "home" || isHome ? $("#collection") : $("#tab-all")).focus({
        preventScroll: true,
      });
      history.replaceState(null, "", "#collection");
      return true;
    }
    if (section === "languages") {
      showLanguageSettings();
      return true;
    }
    if (
      [
        "videos",
        "video-3d",
        "web-invites",
        "walk-in",
        "how-it-works",
        "questions",
      ].includes(section)
    ) {
      showInfo(section);
      return true;
    }
    return false;
  }
  scope.listen(document, "click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (
      event.defaultPrevented ||
      !link ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    if (openRetiredSection(link.hash)) event.preventDefault();
  });
  if (location.hash && !scope.getElementById(location.hash.slice(1)))
    openRetiredSection(location.hash);
  scope.listen($("#invitation-finder"), "submit", (event) => {
    event.preventDefault();
    locale.choose($("#finder-language").value);
    setFilter($("#finder-occasion").value);
    const collection = $("#digital");
    history.replaceState(null, "", "#digital");
    collection.focus({
      preventScroll: true,
    });
    collection.scrollIntoView({
      behavior: motion.matches ? "instant" : "smooth",
      block: "start",
    });
  });
  const entryParameters = new URLSearchParams(location.search);
  const entryLanguage = entryParameters.get("language");
  if (!isHome && ["ta", "te", "kn", "ml", "hi", "en"].includes(entryLanguage)) {
    locale.choose(entryLanguage);
  }
  const entryTheme = entryParameters.get("theme");
  if (
    !isHome &&
    $("#theme-filter-trigger") &&
    entryTheme &&
    Object.hasOwn(designThemes, entryTheme)
  ) {
    currentTheme = entryTheme;
    renderProducts();
  }
  const entryOccasion = entryParameters.get("occasion");
  if (!isHome && entryOccasion && Object.hasOwn(occasionLabels, entryOccasion))
    setFilter(entryOccasion);
  const entryDesign = products.find(
    (p) => String(p.id) === entryParameters.get("design"),
  );
  if (!quickEditor.restore(entryParameters) && entryDesign)
    showPreview(entryDesign);
  function syncBrowserShortlist() {
    try {
      const values = JSON.parse(localStorage.getItem(storageKey) || "[]");
      saved = new Set(
        Array.isArray(values) ? values.filter(Number.isInteger) : [],
      );
      refreshSaved();
      if (dialog.open && dialog.dataset.view === "saved") renderSaved();
    } catch {}
  }
  scope.listen(window, "storage", (event) => {
    if (event.key === storageKey || event.key === null) syncBrowserShortlist();
  });
  scope.listen(window, "pageshow", syncBrowserShortlist);
  if (!isHome && restoredCatalogue && !entryOccasion) {
    if (Object.hasOwn(occasionLabels, restoredCatalogue.filter))
      setFilter(restoredCatalogue.filter);
    if (Object.hasOwn(designThemes, restoredCatalogue.theme))
      currentTheme = restoredCatalogue.theme;
    if ($("#catalogue-search") && typeof restoredCatalogue.query === "string")
      $("#catalogue-search").value = restoredCatalogue.query;
    if (
      $("#catalogue-sort") &&
      ["newest", "recommended", "price-low", "price-high"].includes(
        restoredCatalogue.sort,
      )
    )
      $("#catalogue-sort").value = restoredCatalogue.sort;
  }
  updateLanguagePriority();
  renderProducts();
  if (needsCatalogue && products.length) void loadCatalogue(false);
  locale.refreshGrantedLocation();
  (() => {
    const finderFields = [
      {
        id: "finder-occasion",
        title: "What are you celebrating?",
        intro: "Choose the occasion. We’ll help you find the invitation.",
        icon: "lotus",
        action: "Choose occasion",
      },
      {
        id: "finder-language",
        title: "Which language feels like home?",
        intro: "Choose the language you’d like to explore.",
        icon: "globe",
        action: "Choose language",
      },
    ];
    const occasionDetails = {
      all: ["Every beautiful beginning", ""],
      wedding: ["Wedding celebrations", "tamil-blessings"],
      engagement: ["Nichayam & engagement", "tamil-marigold-promise"],
      reception: ["An evening with your loved ones", "tamil-garden-reception"],
      "baby-shower": ["Seemantham & baby shower", "tamil-little-bloom"],
      housewarming: ["A warm welcome home", "tamil-welcome-home"],
      birthday: ["A day worth celebrating", "birthday-wishes"],
    };
    const languageScripts = {
      ta: ["தமிழ்", "ta"],
      te: ["తెలుగు", "te"],
      kn: ["ಕನ್ನಡ", "kn"],
      ml: ["മലയാളം", "ml"],
      hi: ["हिन्दी", "hi"],
      en: ["Aa", "en"],
    };
    let activeField = null;
    function syncField(field) {
      const select = scope.getElementById(field.id);
      const value = select.selectedOptions[0]?.textContent || "";
      scope.getElementById(`${field.id}-value`).textContent = value;
      scope.getElementById(`${field.id}-trigger`).title = value;
    }
    function openPicker(field) {
      cancelPreview();
      activeField = field;
      finderFields.forEach((item) =>
        scope
          .getElementById(`${item.id}-trigger`)
          .setAttribute("aria-expanded", "false"),
      );
      const select = scope.getElementById(field.id);
      const isLanguage = field.id === "finder-language";
      dialog.dataset.view = "finder-picker";
      const options = [...select.options]
        .map((option) => {
          const value = option.value;
          const isAll = value === "all";
          const details = occasionDetails[value];
          const script = languageScripts[value];
          const art = isAll
            ? `<span class="finder-option-symbol">${icon(isLanguage ? "globe" : "lotus")}</span>`
            : isLanguage
              ? `<span class="finder-option-script" lang="${script[1]}">${script[0]}</span>`
              : `<span class="finder-option-art"><img src="/assets/vow-and-bloom/${details[1]}.webp" alt="" width="40" height="54"></span>`;
          const subtitle = isAll
            ? isLanguage
              ? "Explore every available language"
              : "Explore every occasion"
            : isLanguage
              ? "Invitation designs"
              : details[0];
          return `<label class="finder-choice${isAll ? " finder-choice-all" : ""}"><input type="radio" name="finder-choice" value="${escapeHTML(value)}"${value === select.value ? " checked" : ""}><span class="finder-choice-surface">${art}<span class="finder-choice-copy"><strong>${escapeHTML(option.textContent)}</strong><small>${escapeHTML(subtitle)}</small></span><span class="finder-choice-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg></span></span></label>`;
        })
        .join("");
      $("#dialog-content").innerHTML =
        `<form class="finder-picker${isLanguage ? " finder-picker-language" : ""}" id="finder-picker-form" data-finder-field="${field.id}"><header><span class="eyebrow">${isLanguage ? "WORDS THAT FEEL LIKE HOME" : "A MOMENT TO CELEBRATE"}</span><h2 id="dialog-title">${field.title}</h2><p>${field.intro}</p></header><fieldset class="finder-choice-grid"><legend class="visually-hidden">${isLanguage ? "Choose your invitation language" : "Choose your occasion"}</legend>${options}</fieldset><footer class="finder-picker-footer"><button type="button" class="text-link" data-close>Cancel</button><button type="submit" class="button button-primary">${field.action} ${icon("arrow")}</button></footer></form>`;
      scope
        .getElementById(`${field.id}-trigger`)
        .setAttribute("aria-expanded", "true");
      dialog.showModal();
      document.body.classList.add("dialog-open");
      $(".dialog-close").focus({
        preventScroll: true,
      });
    }
    for (const field of finderFields) {
      const select = scope.getElementById(field.id);
      if (!select) continue;
      const label = select.parentElement;
      const wrapper = document.createElement("div");
      wrapper.className = "finder-field";
      label.parentElement.insertBefore(wrapper, label);
      wrapper.append(label);
      wrapper.append(select);
      select.hidden = true;
      label.id = `${field.id}-label`;
      label.htmlFor = `${field.id}-trigger`;
      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.id = `${field.id}-trigger`;
      trigger.className = "finder-select-trigger";
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.setAttribute("aria-controls", "content-dialog");
      trigger.setAttribute("aria-expanded", "false");
      trigger.setAttribute("aria-labelledby", `${label.id} ${field.id}-value`);
      trigger.innerHTML = `<span class="finder-trigger-symbol">${icon(field.icon)}</span><span id="${field.id}-value" class="finder-trigger-value"></span><svg class="finder-trigger-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>`;
      wrapper.append(trigger);
      syncField(field);
      scope.listen(trigger, "click", () => openPicker(field));
      scope.listen(select, "change", () => syncField(field));
    }
    scope.listen(document, "submit", (event) => {
      if (event.target.id !== "finder-picker-form") return;
      event.preventDefault();
      const field = finderFields.find(
        (item) => item.id === event.target.dataset.finderField,
      );
      if (!field) return;
      const selected = event.target.querySelector(
        'input[name="finder-choice"]:checked',
      );
      if (!selected) return;
      const select = scope.getElementById(field.id);
      select.value = selected.value;
      select.dispatchEvent(
        new Event("change", {
          bubbles: true,
        }),
      );
      dialog.close();
    });
    scope.listen(dialog, "close", () => {
      if (!activeField || dialog.open) return;
      const trigger = scope.getElementById(`${activeField.id}-trigger`);
      trigger.setAttribute("aria-expanded", "false");
      activeField = null;
      trigger.focus({
        preventScroll: true,
      });
    });
  })();
  let themePickerOpen = false;
  scope.listen($("#theme-filter-trigger"), "click", () => {
    cancelPreview();
    themePickerOpen = true;
    dialog.dataset.view = "theme-picker";
    const options = Object.entries(designThemes)
      .map(([key, label]) => {
        const choices = products.filter(
          (p) => key === "all" || p.collection === key,
        );
        const art =
          key === "all"
            ? `<span class="finder-option-symbol">${icon("lotus")}</span>`
            : `<span class="finder-option-art"><img src="${escapeHTML(choices[0]?.image || "")}" alt="" width="40" height="54"></span>`;
        return `<label class="finder-choice${key === "all" ? " finder-choice-all" : ""}"><input type="radio" name="design-theme" value="${key}"${key === currentTheme ? " checked" : ""}><span class="finder-choice-surface">${art}<span class="finder-choice-copy"><strong>${escapeHTML(label)}</strong><small>${choices.length} design${choices.length === 1 ? "" : "s"} in the collection</small></span><span class="finder-choice-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg></span></span></label>`;
      })
      .join("");
    $("#dialog-content").innerHTML =
      `<form class="finder-picker" id="theme-picker-form"><header><span class="eyebrow">A DESIGN THAT FEELS LIKE YOU</span><h2 id="dialog-title">Choose your invitation theme.</h2><p>Find the artwork you love. Your occasion and language filters still apply.</p></header><fieldset class="finder-choice-grid"><legend class="visually-hidden">Design theme</legend>${options}</fieldset><footer class="finder-picker-footer"><button type="button" class="text-link" data-close>Cancel</button><button type="submit" class="button button-primary">Show designs ${icon("arrow")}</button></footer></form>`;
    $("#theme-filter-trigger").setAttribute("aria-expanded", "true");
    dialog.showModal();
    document.body.classList.add("dialog-open");
    $(".dialog-close").focus({
      preventScroll: true,
    });
  });
  scope.listen(document, "submit", (event) => {
    if (event.target.id !== "theme-picker-form") return;
    event.preventDefault();
    const value = event.target.querySelector(
      "[name=design-theme]:checked",
    )?.value;
    if (!Object.hasOwn(designThemes, value)) return;
    currentTheme = value;
    renderProducts();
    dialog.close();
  });
  scope.listen(dialog, "close", () => {
    if (!themePickerOpen || dialog.open) return;
    themePickerOpen = false;
    $("#theme-filter-trigger").setAttribute("aria-expanded", "false");
    $("#theme-filter-trigger").focus({
      preventScroll: true,
    });
  });
}
