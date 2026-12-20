# ADR 0008: ダークモードは OS の設定に合わせる

- **Status**: Accepted
- **Date**: 2026-12-20

## Context

ADR 0001 は「ライトテーマ専用」と決めていた。理由は、ダークモードの切り替えボタンやテーマを覚えるスクリプトがクライアント JS を増やし、CSP を緩める原因になることだった。

一方で、夜に iPhone をダークモードで使うと、このサイトだけが真っ白に光っていた。OS の明暗設定に合わせるだけなら、CSS の `prefers-color-scheme` で色のトークンを入れ替えれば済み、JS も切り替えボタンも要らない。

## Decision

2026-12-20 に Ryota が選んだ（「OSに合わせて対応する」）。

1. **ADR 0001 の 1（ライトテーマ専用）を置き換える。** 色は OS の明暗設定に合わせて切り替える。`color-scheme: light dark` とし、`<meta name="color-scheme" content="light dark">` も置く。
2. **切り替えボタン・テーマを覚える JS・Cookie / localStorage は置かない。** ADR 0001 の「テーマ切替を置かない」はそのまま。JS の予算（ADR 0007）も変えない。
3. **ダーク用の色は `src/styles/tokens.css` の `@media (prefers-color-scheme: dark)` の中で、トークンの値を入れ替えるだけにする。** コンポーネントの CSS は今までどおりトークンを使い、ダーク用の指定を書かない。`light-dark()` は使わない（`tests/unit/architecture.test.ts` で検査）。
4. **コードの色は Expressive Code の `github-light` と `github-dark` を OS の設定で切り替える。** 枠とタブの色は `src/config/palette.ts` の `oklch` と `oklchDark` から渡す。
5. **記事の図（SVG）は、ファイルの中の `<style>` に `@media (prefers-color-scheme: dark)` を書き、ダーク用の色も持つ。** `<img>` で読み込むので、ページの CSS では色を変えられないため（`tests/unit/content-audit.test.ts` で検査）。
6. **OG 画像はライトのまま。** SNS やチャットに貼られた先の明暗は分からないため。

## Consequences

- 夜にダークモードで読んでも、ページだけが明るく光らない。
- 色を変えるときは、ライトとダークの両方の値を決める必要がある。新しい図を描くときも、ダーク用の色を SVG に入れる。
- a11y の検査（axe）をダークモードでも流す（`tests/e2e/smoke.spec.ts`）。
