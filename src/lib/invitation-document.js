import initializeDocuments from "../features/studio/controller/studio-document.js";

const services = {};
initializeDocuments({}, services);

/** Validate persisted content without silently dropping purchased pages or layers. */
export function validatePersonalization(item) {
  if (
    item.origin === "basic" &&
    (!item.basic || typeof item.basic !== "object" || Array.isArray(item.basic))
  )
    throw new Error("Invitation wording is missing.");

  if (item.document == null) {
    if (item.origin === "studio")
      throw new Error("Invitation layout is missing.");
    return item;
  }

  const pending = [{ value: item.document, depth: 0 }];
  let visited = 0;
  while (pending.length) {
    const { value, depth } = pending.pop();
    if (++visited > 100000 || depth > 32)
      throw new Error("This invitation is too complex to save.");
    if (typeof value === "string" && value.startsWith("blob:"))
      throw new Error(
        "This image is temporary. Re-add it as an uploaded image before saving your invitation.",
      );
    if (value && typeof value === "object") {
      for (const child of Object.values(value))
        pending.push({ value: child, depth: depth + 1 });
    }
  }

  const document = services.VizhaStudio.validate(item.document);
  if (
    !document ||
    item.document.design !== item.design ||
    item.document.language !== item.language ||
    document.design !== item.design ||
    document.language !== item.language ||
    !document.layers.length
  )
    throw new Error("The invitation layout does not match this design.");

  if (item.document.pages != null && !Array.isArray(item.document.pages))
    throw new Error("Invalid invitation pages.");

  const original = [item.document, ...(item.document.pages || [])];
  const normalized = [document, ...(document.pages || [])];
  if (
    original.length !== normalized.length ||
    original.some(
      (page, index) =>
        !Array.isArray(page?.layers) ||
        page.layers.length !== normalized[index].layers.length ||
        (page.pages &&
          (!Array.isArray(page.pages) || page.pages.length > 0) &&
          index > 0),
    )
  )
    throw new Error("The invitation contains invalid pages or layers.");

  return { ...item, document };
}
