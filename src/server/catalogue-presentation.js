import { createHash } from "node:crypto";
import delivery from "./catalogue-delivery.json" with { type: "json" };
export const catalogueAsset = (source) => delivery[source] || source;
export function templateFontPath(design, revision, src) {
  if (
    !Number.isSafeInteger(design) ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(revision || "") ||
    !/^data:font\/woff2;base64,[A-Za-z0-9+/=]+$/.test(src)
  )
    return null;
  const hash = createHash("sha256")
    .update(Buffer.from(src.split(",")[1], "base64"))
    .digest("hex");
  return (
    delivery["font:" + hash] ||
    `/assets/template-fonts/${design}/${revision}/${hash}.woff2`
  );
}
// Presentation changes never mutate the persisted revision or purchased snapshot.
export function catalogueDocument(document, design, revision) {
  if (!document) return null;
  const copy = structuredClone(document);
  for (const page of [copy, ...(copy.pages || [])]) {
    for (const layer of page.layers || [])
      if (layer.src) layer.src = catalogueAsset(layer.src);
    for (const font of page.fonts || [])
      font.src = templateFontPath(design, revision, font.src) || font.src;
  }
  return copy;
}
export async function readTemplateFont(pathname, pool) {
  const match =
    /^\/assets\/template-fonts\/(\d+)\/([a-zA-Z0-9_-]{1,100})\/([a-f0-9]{64})\.woff2$/.exec(
      pathname,
    );
  if (!match) return null;
  const { rows } = await pool.query(
    "SELECT r.document FROM product_template_revisions r JOIN products p ON p.id=r.product_id WHERE p.legacy_design_id=$1 AND r.revision=$2",
    [Number(match[1]), match[2]],
  );
  const doc = rows[0]?.document;
  for (const page of doc ? [doc, ...(doc.pages || [])] : [])
    for (const font of page.fonts || []) {
      if (templateFontPath(Number(match[1]), match[2], font.src) === pathname)
        return Buffer.from(font.src.split(",")[1], "base64");
    }
  return null;
}
