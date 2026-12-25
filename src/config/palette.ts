/**
 * CSS 変数を読めない描画先（Satori の OG 画像、Expressive Code の設定）のための色の単一ソース。
 * CSS からは src/styles/tokens.css のカスタムプロパティを使う。
 * `oklch` の値は tokens.css と同じでなければならない（tests/unit/architecture.test.ts で検査）。
 */
export const PALETTE = {
  oklch: {
    '--bg-subtle': 'oklch(0.962 0.003 260)',
    '--border-subtle': 'oklch(0.93 0.003 260)',
  },
  /** ダークモードの同じトークン（tokens.css の prefers-color-scheme: dark の中と同じ値。ADR 0008）。 */
  oklchDark: {
    '--bg-subtle': 'oklch(0.235 0.006 260)',
    '--border-subtle': 'oklch(0.3 0.006 260)',
  },
  /** Satori は OKLCH を描けないので、OG 画像だけ 16 進で持つ。 */
  og: {
    canvas: '#fcfcfd',
    ink: '#22242a',
    heading: '#1f2128',
    secondary: '#525763',
    muted: '#6b707c',
    rule: '#e4e6eb',
  },
  /**
   * ブラウザの枠の色（<meta name="theme-color">）。面（--bg-canvas）を 16 進にしたもの。
   * snow は、雪の降るページのライトの面（--snow-sky、ADR 0011）。
   */
  themeColor: {
    light: '#fcfcfd',
    dark: '#101214',
    snow: '#d8dfe6',
  },
} as const;
