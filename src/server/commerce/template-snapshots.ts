import type { Pool, PoolClient } from "pg";
import { importedDocument } from "../../features/personalization/imported-template.js";

type Item = {
  design: number;
  origin: string;
  basic?: unknown;
  document?: unknown;
};

// Old quick-editor carts stored only wording. Resolve their original revision;
// new saves freeze the complete rendered document so later publications cannot
// change a customer's invitation. One bounded query serves the entire cart.
export async function freezeBasicDocuments<T extends Item>(
  db: Pool | PoolClient,
  items: T[],
  legacy = false,
): Promise<T[]> {
  const pending = items.filter(
    (item) =>
      item.origin === "basic" &&
      !item.document &&
      item.basic &&
      typeof item.basic === "object" &&
      "templateValues" in item.basic,
  );
  if (!pending.length) return items;
  const { rows } = await db.query(
    `SELECT p.legacy_design_id AS design,r.document FROM products p
     JOIN product_template_revisions r ON r.product_id=p.id AND
       r.revision=CASE WHEN $2 THEN 'legacy-v1' ELSE p.metadata->>'templateRevision' END
     WHERE p.legacy_design_id=ANY($1::integer[])`,
    [pending.map((item) => item.design), legacy],
  );
  const documents = new Map(rows.map((row) => [row.design, row.document]));
  return items.map((item) => {
    const document = documents.get(item.design);
    if (!document || item.document || item.origin !== "basic") return item;
    return {
      ...item,
      document: importedDocument(item.basic as Record<string, unknown>, {
        templateDocument: document,
      }),
    };
  });
}
