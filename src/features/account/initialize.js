import { initializeProfile } from "./profile";
import { initializeAccountData } from "./authenticated";
import initializeNetwork from "@/lib/browser/network.js";
import mountAccount from "@/features/account/controller/account.js";

export function initialize(scope) {
  const services = {};
  initializeNetwork(scope, services);
  const onCatalogue = initializeAccountData(scope);
  mountAccount(scope, onCatalogue);
  initializeProfile(scope);
}
