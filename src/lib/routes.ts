/**
 * サイト内 URL の単一ソース。パスはすべて末尾スラッシュあり（astro.config.mjs の trailingSlash: 'always'）。
 * ページ・RSS・llms.txt・OG 画像の参照はここを通す（tests/unit/architecture.test.ts で検査）。
 */

export const HOME_PATH = '/';
export const WRITING_INDEX_PATH = '/writing/';
export const PROJECTS_INDEX_PATH = '/projects/';

export function postPath(id: string): string {
  return `${WRITING_INDEX_PATH}${id}/`;
}

export function projectPath(id: string): string {
  return `${PROJECTS_INDEX_PATH}${id}/`;
}

/** OG 画像ルート（src/pages/og/[...slug].png.ts）の slug。 */
export function postOgSlug(id: string): string {
  return `writing/${id}`;
}

export function projectOgSlug(id: string): string {
  return `projects/${id}`;
}

export function ogImagePath(ogSlug: string): string {
  return `/og/${ogSlug}.png`;
}

/** サイトの URL（末尾スラッシュなし）とパスから絶対 URL を作る。 */
export function absoluteUrl(pathname: string, siteUrl: string): string {
  return new URL(pathname, siteUrl).toString();
}
