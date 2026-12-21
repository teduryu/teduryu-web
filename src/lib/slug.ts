const INDEX_FILE = /\/index(?:\.en)?\.mdx?$/;
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}-/;

/** `slug/index.mdx` / `slug/index.en.mdx` → `slug`（プロジェクト）。 */
export function normalizeProjectSlug(entryPath: string): string {
  return entryPath.replace(INDEX_FILE, '');
}

/** `YYYY-MM-DD-slug/index.mdx` / `index.en.mdx` → `slug`（記事。日付はディレクトリ名だけに持つ）。 */
export function normalizePostSlug(entryPath: string): string {
  return normalizeProjectSlug(entryPath).replace(DATE_PREFIX, '');
}
