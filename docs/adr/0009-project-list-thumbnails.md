# ADR 0009: Projects の一覧に任意のサムネイル画像を置けるようにする

- **Status**: Accepted
- **Date**: 2026-12-21

## Context

トップ（`/`）とプロジェクト一覧（`/projects/`）は文字だけの行で並んでおり、制作物の中身をひと目で掴みにくかった。一方で、Writing に今後増える短い技術メモに毎回サムネイルを要求すると執筆の負担が増える。

## Decision

2026-12-21 に Ryota が決めた。

1. **対象は Projects の一覧だけ（トップ `/` と `/projects/`）。** Writing（トップの Writing 欄と `/writing/`）はテキスト主体のまま維持し、詳細ページ（`/projects/[slug]`）の冒頭にも出さない。これにより ADR 0004 の 7（トップの各行はタイトルだけ）は、Projects の行に限り「サムネイル＋タイトル」へ更新する。
2. **レイアウトは全幅 1 カラムの縦積みカード、画像は上部全面（フルブリード）。** 列幅（`--measure-layout: 39rem`）の 1 カラムと縦の軸を維持したまま、`16:9` の画像をカード上端に敷き、下段にタイトル（`/projects/` では＋要約）と `→` を置く。画像と面・背景の境界がライト・ダーク両方で溶けないよう、`--border-subtle` の細い線を付ける。
3. **スキーマ上は任意（`thumbnail`・`thumbnailDark`）。** 未設定のプロジェクトは従来どおりテキストのみの行として描画する。`thumbnailDark` だけの単独指定はビルド時の Zod スキーマで弾く。
4. **ダークモードは HTML の `<picture>` でゼロ JS 切替する。** ラスタ画像（PNG / WebP 等）はビルド時に `astro:assets`（`sharp`）で WebP 最適化し、`thumbnailDark` が指定された場合は `<source media="(prefers-color-scheme: dark)">` で出し分ける（ADR 0008・JS 予算 ADR 0007 を維持）。SVG サムネイルは図解と同様に 1 枚の SVG 内の `<style>` に `@media (prefers-color-scheme: dark)` を持たせて `thumbnail` のみに指定し（`content-audit.test.ts` と整合）、そのまま配信する。
5. **アクセシビリティ。** 行全体が `<a>` リンクでタイトルと要約を持つため、一覧サムネイルは装飾扱い（`alt=""`）として読み上げの重複を避ける。

## Consequences

- 制作物の見た目や構成を一覧の段階で把握しやすくなる。
- 記事執筆のたびにサムネイルを用意する手間は増えない。
- 非公開プロジェクト（`visibility: 'private'`）のサムネイルには、学内データや機密情報が写り込まない画像・抽象 SVG を選ぶ必要がある（`docs/EDITORIAL.md` 第 5 節）。
