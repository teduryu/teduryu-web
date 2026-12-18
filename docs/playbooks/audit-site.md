# サイト包括監査 Playbook

1. `bash scripts/context-snapshot.sh` と `pnpm verify` を実行する。
2. `content/posts/` と `content/projects/` のタグ表記揺れ・古い記述・機密リスク・AI 定型表現を点検する。
3. `package.json` と `dist/` に不要な依存や想定外の `<script>` が増えていないか確認する。
4. 修正が必要な項目だけ `chore/audit-YYYYMMDD` ブランチで PR を作成し、優先度順に報告する。
