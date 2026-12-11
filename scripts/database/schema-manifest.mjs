import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../../src/server/database/", import.meta.url);
const directory = new URL("migrations/", root);
const manifest = Object.fromEntries(
  await Promise.all(
    (await readdir(directory))
      .filter((name) => name.endsWith(".sql"))
      .sort()
      .map(async (name) => [
        name,
        createHash("sha256")
          .update(await readFile(new URL(name, directory)))
          .digest("hex"),
      ]),
  ),
);
const path = new URL("schema-manifest.json", root);
const content = JSON.stringify(manifest, null, 2) + "\n";
const args = process.argv.slice(2);
if (args.length === 1 && args[0] === "--write") {
  await writeFile(path, content);
  console.log("Updated release schema manifest. Review it with the migration.");
} else if (args.length) {
  throw Error("Usage: node scripts/database/schema-manifest.mjs [--write]");
} else if ((await readFile(path, "utf8")) !== content) {
  throw Error(
    "Release schema manifest is stale. Review the migration changes.",
  );
} else {
  console.log(
    `Release schema manifest matches ${Object.keys(manifest).length} migrations.`,
  );
}
