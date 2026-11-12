import initializeNetwork from "@/lib/browser/network.js";
import mountAccount from "@/features/account/controller/account.js";

export function initialize(scope) {
  const services = {};
  initializeNetwork(scope, services);
  mountAccount(scope, services);
}
