# 新規記事作成 Playbook（シンプル PR 型）

1. `bash scripts/context-snapshot.sh` で既存記事を確認する。
2. `docs/EDITORIAL.md` を読み込み、文体・AI 臭禁止・機密基準を確認する。
3. `git checkout -b post/<slug>` で作業ブランチを作成する。
4. `content/posts/YYYY-MM-DD-<slug>/index.mdx` を作成する。
   - 公開予定 PR は `draft: false` にする（未完成の仕掛かり記事のみ `draft: true`）。
   - タグ・日付表示・説明文の追加など、ADR 0004 で外した情報は足さない（frontmatter のスキーマは `src/lib/schema.ts`）。
   - 図解が必要なら軽量な静的 SVG を同ディレクトリに Colocation し、非空の `alt` を付ける。SVG の中の `<style>` に `@media (prefers-color-scheme: dark)` でダーク用の色も書く（既存の図をまねる。ADR 0008）。
   - `<Callout>`・`<Figure>`・`<Footnote>` は import せずにそのまま使う（ページ側から渡される）。画像・SVG だけ同ディレクトリから import する。
5. `pnpm verify` を通し、`gh pr create` で PR を作成してプレビュー URL を報告する。
