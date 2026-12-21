# 新規プロジェクト紹介ページ作成 Playbook

1. `bash scripts/context-snapshot.sh` と `docs/EDITORIAL.md`（第 4.1 節・第 4.3 節・第 5 節）を確認する。
2. `git checkout -b project/<slug>` で作業ブランチを作成する。
3. `visibility`（`public` / `private`）を確定する。
4. `visibility: 'private'` の場合、機密実装・API キー・内部エンドポイント・未公開顧客情報・学内限定 URL が一切含まれないよう抽象化する。
5. `content/projects/<slug>/index.mdx` と必要に応じた画像を配置する。
   - Projects は実装メモではなく「何のプロジェクトか」「どんな体験や機能があるか」を伝える純粋な紹介ページとして書き、開発時のこだわりやエピソードを適度に織り込む（細かい技術スタックや検証手順の深掘りは Writing へ寄せる）。
   - 本文中にも 1〜3 点を目安に `<Figure>` で実画面キャプチャやモード比較、利用体験の抽象図を積極的に配置し、言葉だけでイメージしにくい体験をひと目で掴めるようにする（`docs/EDITORIAL.md` 第 4.1 節）。ラスタ画像はライト／ダーク別に `dark={...}` を指定でき、SVG は横長＋`*-narrow.svg`＋ダークモード色定義を揃える。
   - 一覧用サムネイル（任意）は同ディレクトリに置き、frontmatter の `thumbnail`（`16:9` 推奨・上部全面表示）で参照する。ラスタ画像でライト／ダーク別にしたい場合は `thumbnailDark` も併記する。SVG を使う場合は図解と同じく 1 枚の SVG 内に `@media (prefers-color-scheme: dark)` を持たせ、`thumbnail` のみに指定する（ADR 0008・0009）。
   - `visibility: 'private'` のサムネイル・本文図には、学内データや認証後の実データなど公開できない情報が写り込まない画像または抽象 SVG を使用する。
6. `pnpm verify` を通し、`gh pr create` で PR を作成してプレビュー URL を報告する。
