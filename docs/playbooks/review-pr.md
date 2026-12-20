# 独立 PR 監査 Playbook（別セッション用）

執筆・実装したセッションとは独立したエージェントセッションから実行し、バイアスのない監査を行う。

1. `gh pr view <PR_NUMBER>` と `gh pr diff <PR_NUMBER>` で対象差分を取得する。
2. `AGENTS.md`・`ARCHITECTURE.md`・`docs/EDITORIAL.md` と照合し、以下を点検する:
   - 非妥協制約（0 KB JS・システムフォント・OS に合わせた配色（ダーク用は tokens.css だけ）・2 階層 IA・ゼロトラッキング）の逸脱がないか
   - 保護ファイル（`public/_headers`, `wrangler.jsonc`, `src/config/site.ts`, `.github/workflows/*`）の意図せぬ改変がないか
   - 記事の場合：AI 定型句・事実誤認・根拠のない数値・機密や本名の混入がないか
3. 指摘事項がある場合のみ `gh pr comment <PR_NUMBER>` またはチャットで優先度順に報告する。
