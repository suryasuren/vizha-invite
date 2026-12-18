import { initialize as initializeStorefront } from "@/features/storefront/initialize";
import mountInformation from "./controller/info-pages";

export async function initialize(scope) {
  await initializeStorefront(scope);
  if (!scope.disposed) mountInformation(scope);
}
