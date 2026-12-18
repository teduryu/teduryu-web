# 新規プロジェクト記録作成 Playbook

1. `bash scripts/context-snapshot.sh` と `docs/EDITORIAL.md`（第 4.2 節・第 5 節）を確認する。
2. `git checkout -b project/<slug>` で作業ブランチを作成する。
3. `affiliation`（`personal` / `ryvekt`）と `visibility`（`public` / `private`）を確定する。
4. `visibility: 'private'` の場合、機密実装・API キー・内部エンドポイント・未公開顧客情報・学内限定 URL が一切含まれないよう抽象化する。
5. `content/projects/<slug>/index.mdx` と必要に応じた静的 SVG を配置する。
6. `pnpm verify` を通し、`gh pr create` で PR を作成してプレビュー URL を報告する。
