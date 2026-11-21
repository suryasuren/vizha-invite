import manifest from "./style-bundles.json";
export function bundledStyles(styles: string[]): string[] {
  return (manifest as Record<string, string[]>)[styles.join("|")] || styles;
}
