// Each invitation has its own working copy and an independent, committed cart snapshot.
// Per-item keys avoid rewriting unrelated invitations when a second tab edits the cart.
export const CART_PREFIX = "vizha-cart-v1:";
const WORK_PREFIX = "vizha-personalization-v1:";
const languages = ["ta", "te", "kn", "ml", "hi", "en"];
export const textFields = [
  "kicker",
  "heading",
  "age",
  "date",
  "time",
  "place",
  "closing",
];
const validId = (id) =>
  typeof id === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(id);
const copy = (value) => JSON.parse(JSON.stringify(value));

export function wording(sample, draft) {
  const result = copy(sample);
  if (!draft || typeof draft !== "object") return result;
  for (const field of textFields)
    if (typeof draft[field] === "string")
      result[field] = draft[field].slice(0, 2000);
  if (
    Array.isArray(draft.people) &&
    draft.people.length === sample.people.length
  )
    result.people = draft.people.map((value, index) =>
      typeof value === "string" ? value.slice(0, 2000) : sample.people[index],
    );
  for (const field of ["date", "time", "place"])
    if (typeof draft.detailLabels?.[field] === "string")
      result.detailLabels[field] = draft.detailLabels[field].slice(0, 2000);
  if (result.templateValues && draft.templateValues)
    for (const key of Object.keys(result.templateValues))
      if (typeof draft.templateValues[key] === "string")
        result.templateValues[key] = draft.templateValues[key].slice(0, 2000);
  return result;
}

export function textSnapshot(content) {
  return Object.fromEntries(
    [...textFields, "people", "detailLabels", "templateValues"].map((key) => [
      key,
      copy(content[key] ?? ""),
    ]),
  );
}

export function createInvitation(design, language, basic) {
  return {
    version: 1,
    id: crypto.randomUUID(),
    design: Number(design),
    language,
    basicLanguage: language,
    origin: "basic",
    basic: copy(basic),
    updatedAt: 0,
  };
}

function validate(value, validateDocument) {
  if (
    !value ||
    value.version !== 1 ||
    !validId(value.id) ||
    !Number.isSafeInteger(value.design) ||
    !languages.includes(value.language) ||
    !["basic", "studio"].includes(value.origin)
  )
    throw Error(
      "This saved invitation could not be opened. Your other invitations are still safe.",
    );
  if (
    value.origin === "basic" &&
    (!value.basic || typeof value.basic !== "object")
  )
    throw Error("This invitation’s wording is unavailable.");
  if (value.document) {
    value.document = validateDocument(value.document);
    if (
      !value.document ||
      value.document.design !== value.design ||
      value.document.language !== value.language
    )
      throw Error("This invitation’s saved design could not be opened.");
  }
  if (value.origin === "studio" && !value.document)
    throw Error("This invitation’s saved design is unavailable.");
  return value;
}

export function invitationStore(storage, validateDocument) {
  const read = (prefix, id) => {
    if (!validId(id)) throw Error("This invitation link is invalid.");
    const raw = storage.getItem(prefix + id);
    if (!raw) return null;
    const value = validate(JSON.parse(raw), validateDocument);
    if (value.id !== id)
      throw Error("This invitation link does not match the saved design.");
    return value;
  };
  const write = (prefix, value) => {
    validate(copy(value), validateDocument);
    try {
      storage.setItem(prefix + value.id, JSON.stringify(value));
    } catch {
      throw Error(
        "Your changes could not be saved. Browser storage is full or unavailable. Keep this editor open and free some space, then try again.",
      );
    }
  };
  return {
    working: (id) => read(WORK_PREFIX, id),
    saveWorking: (value) => write(WORK_PREFIX, value),
    item(id) {
      const value = read(CART_PREFIX, id);
      return value ? { ...value, cartRevision: value.updatedAt } : null;
    },
    list() {
      const items = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(CART_PREFIX))
          items.push(this.item(key.slice(CART_PREFIX.length)));
      }
      return items.filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
    },
    add(value) {
      const previous = read(CART_PREFIX, value.id);
      if (value.cartRevision && previous?.updatedAt !== value.cartRevision)
        throw Error(
          "This cart item changed in another editor or was removed. Reopen it from the cart before saving again.",
        );
      if (previous && !value.cartRevision)
        throw Error(
          "This invitation is already in your cart. Open it from the cart to edit it.",
        );
      const saved = {
        ...copy(value),
        updatedAt: Math.max(Date.now(), (previous?.updatedAt || 0) + 1),
      };
      delete saved.cartRevision;
      // Only the chosen language is purchased; alternate working drafts stay out of the cart.
      delete saved.languageDrafts;
      write(CART_PREFIX, saved);
      value.cartRevision = saved.updatedAt;
      value.updatedAt = saved.updatedAt;
      return saved;
    },
    remove(id) {
      if (!validId(id)) throw Error("This invitation link is invalid.");
      storage.removeItem(CART_PREFIX + id);
    },
  };
}

export function browserInvitationStore(validateDocument) {
  return invitationStore(
    {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
      removeItem: (key) => localStorage.removeItem(key),
      key: (index) => localStorage.key(index),
      get length() {
        return localStorage.length;
      },
    },
    validateDocument,
  );
}
