# リモート開発標準ループ（Gemini Task × gh）

1. `gh repo clone teduryu/teduryu-web -- --depth=50`
2. `cd teduryu-web && bash scripts/bootstrap.sh && bash scripts/context-snapshot.sh`
3. 目的別ブランチを作成:
   - 機能追加: `git checkout -b feat/<slug>`
   - 不具合修正: `git checkout -b fix/<slug>`
   - 記事作成: `git checkout -b post/<slug>`
   - プロジェクト追加: `git checkout -b project/<slug>`
   - 保守・監査: `git checkout -b chore/<slug>`
4. 実装・編集（必要に応じ `pnpm format` で整形）
5. `pnpm verify` を実行し、全項目（lint / typecheck / unit / build / postbuild）の通過を確認
6. コミット & プッシュ後、`.github/PULL_REQUEST_TEMPLATE.md` に沿って `gh pr create` を実行
7. `gh pr checks` で CI 通過と Cloudflare Workers プレビュー URL を確認し、人間へ報告（自己マージ厳禁）
