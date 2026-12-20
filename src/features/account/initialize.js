import { initializeProfile } from "./profile";
import { initializeAccountData } from "./authenticated";
import initializeNetwork from "@/lib/browser/network.js";
import mountSelects from "@/lib/browser/select-enhance.js";
import mountAccount from "@/features/account/controller/account.js";

export function initialize(scope) {
  const services = {};
  initializeNetwork(scope, services);
  const onCatalogue = initializeAccountData(scope);
  mountAccount(scope, onCatalogue);
  mountSelects(scope);
  initializeProfile(scope);
}
