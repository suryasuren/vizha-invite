import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const publicTypes = new Map([
  [".avif", "image/avif"],
  [".webp", "image/webp"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".svg", "image/svg+xml"],
  [".gif", "image/gif"],
  [".ico", "image/x-icon"],
  [".woff2", "font/woff2"],
  [".woff", "font/woff"],
  [".ttf", "font/ttf"],
  [".otf", "font/otf"],
]);

export async function inventoryAssets(root) {
  const base = path.resolve(root);
  const objects = [];
  const excluded = [];
  for (const [directory, visibility] of [
    ["public/assets", "public"],
    ["design-assets", "private"],
  ]) {
    async function walk(relative) {
      const full = path.join(base, relative);
      const info = await lstat(full);
      if (info.isSymbolicLink())
        throw Error(`Asset symlink requires review: ${relative}`);
      if (info.isDirectory()) {
        const entries = await readdir(full);
        for (const entry of entries.sort()) {
          if (entry.startsWith(".")) {
            excluded.push({
              path: `${relative}/${entry}`,
              reason: "hidden entry",
            });
          } else await walk(path.join(relative, entry));
        }
        return;
      }
      if (!info.isFile()) throw Error(`Unsupported asset entry: ${relative}`);
      const extension = path.extname(relative).toLowerCase();
      const mimeType = publicTypes.get(extension);
      if (visibility === "public" && !mimeType) {
        excluded.push({
          path: relative,
          reason: "keep application/metadata file in repository",
        });
        return;
      }
      const bytes = await readFile(full);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      objects.push({
        source: relative,
        visibility,
        bytes: bytes.length,
        sha256,
        mimeType: mimeType || "application/octet-stream",
        key: `${visibility === "public" ? "website" : "sources"}/${sha256}/${path.basename(relative)}`,
        ...(visibility === "public"
          ? { originalURL: `/${relative.slice("public/".length)}` }
          : {}),
      });
    }
    await walk(directory);
  }
  const summary = Object.fromEntries(
    ["public", "private"].map((visibility) => {
      const rows = objects.filter((o) => o.visibility === visibility);
      return [
        visibility,
        { files: rows.length, bytes: rows.reduce((n, o) => n + o.bytes, 0) },
      ];
    }),
  );
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    summary,
    objects,
    excluded,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const manifest = await inventoryAssets(process.cwd());
  process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
}
