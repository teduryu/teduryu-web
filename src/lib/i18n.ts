/**
 * 言語判定（Accept-Language）と UI 文言の単一ソース。
 * 切り替えボタン・Cookie・クライアント JS を置かず、ブラウザの言語設定だけで自動切替する。
 */

export type Locale = 'ja' | 'en';

export const DEFAULT_LOCALE: Locale = 'ja';
export const SUPPORTED_LOCALES: readonly Locale[] = ['ja', 'en'];
export const EN_PREFIX = '/en';

export interface UiText {
  readonly lang: Locale;
  readonly ogLocale: string;
  readonly siteDescription: string;
  readonly projects: string;
  readonly projectsDescription: string;
  readonly writing: string;
  readonly writingDescription: string;
  readonly backNavLabel: string;
  readonly emailLabel: (email: string) => string;
  readonly emptyList: string;
  readonly notFoundTitle: string;
  readonly notFoundDescription: string;
  readonly notFoundBody: string;
  readonly footnoteShow: (label: string) => string;
  readonly footnoteLabel: (label: string) => string;
  readonly footnoteClose: string;
  readonly endnotesHeading: string;
  readonly endnoteBack: (label: string) => string;
  readonly llmsEmpty: string;
}

export const UI_TEXT: Record<Locale, UiText> = {
  ja: {
    lang: 'ja',
    ogLocale: 'ja_JP',
    siteDescription: '個人開発と技術メモの記録。',
    projects: 'プロジェクト',
    projectsDescription: 'プロジェクトの一覧。',
    writing: '記事',
    writingDescription: '記事の一覧。',
    backNavLabel: '戻る',
    emailLabel: (email) => `メール（${email}）`,
    emptyList: '公開準備中です。',
    notFoundTitle: 'ページが見つかりませんでした',
    notFoundDescription: 'ページが見つかりませんでした。',
    notFoundBody:
      'お探しのページは移動または削除された可能性があります。左上の「← teduryu」からトップに戻れます。',
    footnoteShow: (label) => `脚注 ${label} を表示`,
    footnoteLabel: (label) => `注 ${label}`,
    footnoteClose: '脚注を閉じる',
    endnotesHeading: '脚注',
    endnoteBack: (label) => `本文の脚注 ${label} に戻る`,
    llmsEmpty: '(準備中)',
  },
  en: {
    lang: 'en',
    ogLocale: 'en_US',
    siteDescription: 'Personal projects and technical notes.',
    projects: 'Projects',
    projectsDescription: 'List of projects.',
    writing: 'Writing',
    writingDescription: 'List of articles.',
    backNavLabel: 'Back',
    emailLabel: (email) => `Email (${email})`,
    emptyList: 'Coming soon.',
    notFoundTitle: 'Page not found',
    notFoundDescription: 'The requested page could not be found.',
    notFoundBody:
      'The page you are looking for may have been moved or removed. Use "← teduryu" in the top left to return home.',
    footnoteShow: (label) => `Show footnote ${label}`,
    footnoteLabel: (label) => `Note ${label}`,
    footnoteClose: 'Close footnote',
    endnotesHeading: 'Footnotes',
    endnoteBack: (label) => `Back to footnote ${label} in text`,
    llmsEmpty: '(Coming soon)',
  },
};

interface WeightedMatch {
  q: number;
  order: number;
}

function parseQuality(params: string[]): number {
  for (const param of params) {
    const trimmed = param.trim().toLowerCase();
    if (!trimmed.startsWith('q=')) continue;
    const parsed = Number.parseFloat(trimmed.slice(2));
    if (Number.isNaN(parsed)) return 0;
    return Math.min(1, Math.max(0, parsed));
  }
  return 1;
}

/**
 * HTTP の Accept-Language ヘッダー（RFC 9110）から表示言語を決める。
 * - ヘッダーなし・空・`*` のみ: 既定の `ja`
 * - `ja` の優先度が `en` より高い（同率なら先に現れた方）: `ja`
 * - それ以外（`en` 優先、または `fr`/`de`/`ko` 等の日本語以外の言語）: `en`
 */
export function resolveLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage?.trim()) return DEFAULT_LOCALE;

  let ja: WeightedMatch | undefined;
  let en: WeightedMatch | undefined;
  let hasExplicitTag = false;

  const parts = acceptLanguage.split(',');
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]?.trim();
    if (!part) continue;

    const [rawTag, ...params] = part.split(';');
    const tag = rawTag?.trim().toLowerCase() ?? '';
    if (!tag) continue;

    const q = parseQuality(params);
    if (tag !== '*') {
      hasExplicitTag = true;
    }
    if (q <= 0) continue;

    const primary = tag.split('-')[0];
    if (primary === 'ja') {
      if (!ja || q > ja.q) ja = { q, order: i };
    } else if (primary === 'en') {
      if (!en || q > en.q) en = { q, order: i };
    }
  }

  if (!hasExplicitTag) return DEFAULT_LOCALE;
  if (ja && (!en || ja.q > en.q || (ja.q === en.q && ja.order < en.order))) {
    return 'ja';
  }
  return 'en';
}

/** MDX ファイルパスから言語を判定する（`*.en.mdx` / `*.en.md` なら `en`）。 */
export function localeFromFilePath(filePath: string | undefined): Locale {
  return filePath && /\.en\.mdx?$/i.test(filePath) ? 'en' : 'ja';
}

/** `/en/...` の先頭プレフィックスを剥がし、正規パス（`/` 始まり）へ戻す。 */
export function stripLocalePrefix(pathname: string): string {
  if (pathname === EN_PREFIX || pathname === `${EN_PREFIX}/`) return '/';
  if (pathname.startsWith(`${EN_PREFIX}/`)) return pathname.slice(EN_PREFIX.length);
  return pathname;
}

/** 言語に応じた静的アセットのパスを返す（`en` のみ `/en` を前置する）。 */
export function toLocaleAssetPath(pathname: string, locale: Locale): string {
  if (locale === 'ja') return pathname;
  if (pathname === EN_PREFIX || pathname.startsWith(`${EN_PREFIX}/`)) return pathname;
  return pathname === '/' ? `${EN_PREFIX}/` : `${EN_PREFIX}${pathname}`;
}
