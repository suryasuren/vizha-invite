import initializeDocuments from "../../features/studio/controller/studio-document.js";
import { BackendError } from "../environment";

// Share the document validator with the renderer; initialization does no browser I/O.
const services = {} as {
  VizhaStudio: {
    validate: (
      value: unknown,
    ) => { design: number; language: string; layers: unknown[] } | null;
  };
};
initializeDocuments({}, services);

export function validatePersonalization(item: {
  design: number;
  language: string;
  origin: string;
  basic?: unknown;
  document?: unknown;
}) {
  if (
    item.origin === "basic" &&
    (!item.basic || typeof item.basic !== "object" || Array.isArray(item.basic))
  )
    throw new BackendError(
      "Invitation wording is missing.",
      400,
      "INVALID_CART",
    );
  if (item.document !== undefined && item.document !== null) {
    // Blob URLs cannot be restored on another device.
    const pending: unknown[] = [item.document];
    while (pending.length) {
      const value = pending.pop();
      if (typeof value === "string" && value.startsWith("blob:"))
        throw new BackendError(
          "This image is temporary. Re-add it as an uploaded image before saving your invitation.",
          400,
          "INVALID_CART",
        );
      if (value && typeof value === "object")
        for (const child of Object.values(value)) pending.push(child);
    }
    const document = services.VizhaStudio.validate(item.document);
    if (
      !document ||
      document.design !== item.design ||
      document.language !== item.language ||
      !document.layers.length
    )
      throw new BackendError(
        "The invitation layout does not match this design.",
        400,
        "INVALID_CART",
      );
    return { ...item, document };
  }
  if (item.origin === "studio")
    throw new BackendError(
      "Invitation layout is missing.",
      400,
      "INVALID_CART",
    );
  return item;
}
