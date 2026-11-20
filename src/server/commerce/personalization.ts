import { validatePersonalization as validateContent } from "../../lib/invitation-document.js";
import { BackendError } from "../environment";

export function validatePersonalization(item: {
  design: number;
  language: string;
  origin: string;
  basic?: unknown;
  document?: unknown;
}) {
  try {
    return validateContent(item);
  } catch (error) {
    throw new BackendError(
      error instanceof Error ? error.message : "Invalid invitation layout.",
      400,
      "INVALID_CART",
    );
  }
}
