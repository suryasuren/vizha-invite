import { initialize as initializeStorefront } from "@/features/storefront/initialize";
import mountInformation from "./controller/info-pages";

export function initialize(scope) {
  initializeStorefront(scope);
  mountInformation(scope);
}
