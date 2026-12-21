# 新規記事作成 Playbook（シンプル PR 型）

1. `bash scripts/context-snapshot.sh` で既存記事を確認する。
2. `docs/EDITORIAL.md` を読み込み、文体・図解方針・AI 臭禁止・機密基準を確認する。
3. `git checkout -b post/<slug>` で作業ブランチを作成する。
4. `content/posts/YYYY-MM-DD-<slug>/index.mdx` を作成する。
   - 公開予定 PR は `draft: false` にする（未完成の仕掛かり記事のみ `draft: true`）。
   - タグ・日付表示・説明文の追加など、ADR 0004 で外した情報は足さない（frontmatter のスキーマは `src/lib/schema.ts`）。
   - 仕組み・比較・処理フローなど文字だけで追いにくい箇所には、1〜3 点を目安に `<Figure>` で図解や画像を積極的に配置する（`docs/EDITORIAL.md` 第 4.1 節）。
   - 静的 SVG 図解は同ディレクトリに Colocation し、横長と狭い画面用の縦長（幅 360 の `*-narrow.svg`）の 2 枚を用意して `<Figure src={...} narrow={...} />` で渡す。SVG 内の `<style>` に `@media (prefers-color-scheme: dark)` でダーク用の色も書く（ADR 0008）。ラスタ画像でライト／ダーク別にする場合は `dark={...}` を使う。いずれも非空の `alt` と見どころを補足する `caption` を付ける。
   - `<Callout>`・`<Figure>`・`<Footnote>` は import せずにそのまま使う（ページ側から渡される）。画像・SVG だけ同ディレクトリから import する。
5. `pnpm verify` を通し、`gh pr create` で PR を作成してプレビュー URL を報告する。
