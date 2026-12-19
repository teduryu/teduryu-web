/**
 * Speculation Rules（同一オリジンのページを先読みする）の JSON。
 * BaseLayout の <script type="speculationrules"> と、astro.config.mjs の CSP ハッシュの
 * 両方がこの文字列を使う。中身を変えるとハッシュも自動で変わる。
 */
export const SPECULATION_RULES_JSON = JSON.stringify({
  prerender: [{ where: { href_matches: '/*' }, eagerness: 'moderate' }],
});
