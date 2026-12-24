import mountLogin from "@/features/login/controller/login.js";
import { initializeLoginStory } from "./controller/story.js";

export function initialize(scope) {
  mountLogin(scope);
  initializeLoginStory(scope);
}
