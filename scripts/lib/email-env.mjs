import nextEnv from "@next/env";
import { fileURLToPath } from "node:url";

export const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
// Use Next's environment precedence for CLI tools too; never print loaded values.
nextEnv.loadEnvConfig(projectRoot, process.env.NODE_ENV !== "production", {
  info() {},
  error() {
    throw new Error("Could not load local environment configuration.");
  },
});
