import nextEnv from "@next/env";
import { fileURLToPath } from "node:url";

export const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
nextEnv.loadEnvConfig(projectRoot, process.env.NODE_ENV !== "production", {
  info() {},
  error() {
    throw new Error("Could not load local environment configuration.");
  },
});
