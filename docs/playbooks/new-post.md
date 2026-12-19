# 新規記事作成 Playbook（シンプル PR 型）

1. `bash scripts/context-snapshot.sh` で既存記事・既存タグを確認する。
2. `docs/EDITORIAL.md` を読み込み、文体・AI 臭禁止・機密基準を確認する。
3. `git checkout -b post/<slug>` で作業ブランチを作成する。
4. `content/posts/YYYY-MM-DD-<slug>/index.mdx` を作成する。
   - 公開予定 PR は `draft: false` にする（未完成の仕掛かり記事のみ `draft: true`）。
   - タグは既存タグを優先再利用し、1〜3 個に絞る。
   - 数式を使わない場合は `math: false`（または省略）とする。
   - 図解が必要なら軽量な静的 SVG を同ディレクトリに Colocation し、非空の `alt` を付ける。
   - `<Callout>`・`<Figure>`・`<Footnote>` は import せずにそのまま使う（ページ側から渡される）。画像・SVG だけ同ディレクトリから import する。
5. `pnpm verify` を通し、`gh pr create` で PR を作成してプレビュー URL を報告する。
