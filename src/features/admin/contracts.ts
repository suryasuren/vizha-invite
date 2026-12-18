export const TEMPLATE_CHUNK_BYTES = 512 * 1024;
export const TEMPLATE_MAX_BYTES = 300 * 1024 * 1024;
export type Category = { id: string; name: string };
export type TemplateRow = {
  id: string;
  code: string;
  name: string;
  category: string;
  unitAmount: number;
  filename: string;
  bytes: number;
  createdAt: string;
  status: "draft" | "ready" | "published" | "archived";
  revision: string | null;
  preparationError: string | null;
  categorySlug: string;
  designId: number | null;
  previewImage: string | null;
};
export type TemplateList = {
  pending: {
    id: string;
    name: string;
    state: string;
    sha256: string | null;
    filename: string;
    unitAmount: number;
    categoryId: string;
  }[];
  templates: TemplateRow[];
  counts: Record<TemplateRow["status"], number>;
  categories: Category[];
  page: number;
  hasMore: boolean;
};
