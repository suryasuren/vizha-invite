import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  // Preserve image rendering and route-specific stylesheet order from the approved design.
  {
    rules: {
      "@next/next/no-img-element": "off",
      "@next/next/no-css-tags": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "public/**",
    "src/features/studio/vendor/**",
    "next-env.d.ts",
  ]),
]);
