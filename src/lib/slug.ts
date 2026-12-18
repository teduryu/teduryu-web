export function normalizePostSlug(entryPath: string): string {
  return entryPath.replace(/\/index\.mdx?$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
}
