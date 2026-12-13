import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import globals from "globals";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      "@next/next/no-img-element": "off",
      "@next/next/no-css-tags": "off",
    },
  },
  {
    // TypeScript already reports unknown names in .ts files; plain JavaScript
    // needs ESLint to catch a missing import before it fails at run time.
    files: ["src/**/*.{js,mjs,cjs}"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { "no-undef": "error" },
  },
  globalIgnores([
    ".next/**",
    "public/**",
    "src/features/studio/vendor/**",
    "next-env.d.ts",
  ]),
]);
