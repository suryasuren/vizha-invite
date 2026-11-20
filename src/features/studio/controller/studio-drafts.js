const unsavedDrafts = new Map();
export const draftKey = (id, language) => `vizha-studio-v1:${id}:${language}`;
export function clearDraftRecovery() {
  unsavedDrafts.clear();
}
export function readDraftSnapshot(id, language, validate) {
  try {
    const raw =
      unsavedDrafts.get(draftKey(id, language)) ??
      localStorage.getItem(draftKey(id, language));
    if (raw === null) return { state: "missing", document: null };
    const document = validate(JSON.parse(raw));
    if (document?.design === Number(id) && document.language === language)
      return { state: "valid", document };
  } catch {}
  return { state: "unreadable", document: null };
}
export function saveDraft(doc) {
  let serialized;
  let storageKey;
  try {
    storageKey = draftKey(doc.design, doc.language);
    serialized = JSON.stringify(doc);
    localStorage.setItem(storageKey, serialized);
    unsavedDrafts.delete(storageKey);
    return true;
  } catch {
    if (serialized && storageKey) unsavedDrafts.set(storageKey, serialized);
    return false;
  }
}
