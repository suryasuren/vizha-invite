import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const source = await readFile(require.resolve("axe-core/axe.min.js"), "utf8");

export async function installAxe(page) {
  await page.evaluate((source) => {
    const script = document.createElement("script");
    script.nonce = document.querySelector("script[nonce]")?.nonce || "";
    script.textContent = source;
    document.head.appendChild(script);
    script.remove();
    if (!window.axe)
      throw Error("Accessibility test library did not initialize.");
  }, source);
}
