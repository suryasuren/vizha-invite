import mountLogin from "@/features/login/controller/login.js";
import { initializeLoginStory } from "./controller/story.js";

/** @param {import("@/lib/browser-scope").BrowserScope} scope
 * @param {() => Promise<void>} [verifyAdmin] */
export function initialize(scope, verifyAdmin) {
  mountLogin(scope, verifyAdmin);
  initializeLoginStory(scope);
}
