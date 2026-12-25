# AGENTS.md — teduryu-web (v6)

本リポジトリは `teduryu` の個人ホームページ（Public / All Rights Reserved）であり、**Web 標準・完全 Zero-Runtime-JS・システムフォント・型安全・クラウド AI エージェント × GitHub CLI（`gh`）リモート開発のモデルケース**である（使うツールは問わない）。本ファイルは **200 行以内**（コードから推測できない制約とポインタのみ）を維持する。

## 1. 最優先の設計制約（Non-Negotiable Constraints）

1. **True Zero-Runtime-JS & System Fonts**
   - 通常閲覧時のクライアント JS は **0 KB** を維持する（例外は 3 つ：コードブロックのコピー処理は上限 5 KB 以内、Safari 向けの先読み `src/scripts/prefetch.ts` は 1 KB 以内。ADR 0007。雪 `src/scripts/snow/` は 404 のほかの全ページで、入口 2 KB＋本体 24 KB 以内。ADR 0011・0012）。読むページでは文字の後ろに降らせ、本文を選ぶ動きをじゃましない。
   - 本文は OS 標準のシステムフォントを使用し、外部 Web フォントの読み込みを追加しない。
   - UI は HTML / CSS 標準で実装する（`<details>`、Popover API、CSS `:has()`、Cross-Document View Transitions）。検索機能・テーマ切替・アクセス解析を追加しない。
2. **No CSS Frameworks & OS-Following Palette**
   - Tailwind CSS や CSS-in-JS を導入しない。`src/styles/` の Modern Vanilla CSS（`@layer reset, tokens, base, prose, utilities;`）と Astro Scoped `<style>` のみ使用する。
   - 雪の色も `tokens.css` の `--snow-*` だけで決め、`src/scripts/` に色を直書きしない。
   - 色は **OS の明暗設定に合わせる**（`color-scheme: light dark`、ADR 0008）。ダーク用の色は `src/styles/tokens.css` の `@media (prefers-color-scheme: dark)` でトークンの値を入れ替えるだけにし、`light-dark()`・テーマ切替ボタン・テーマを覚えるスクリプトを追加しない。記事の図（SVG）はファイル内の `<style>` でダーク用の色も持つ。
   - CSS / `<style>` 内の色の直書き（`#fff`・`rgb()`・`oklch()` など）を禁止し、`src/styles/tokens.css` の OKLCH カスタムプロパティのみを使用する。CSS 変数を読めない Satori（OG 画像）と Expressive Code の設定は `src/config/palette.ts` から色を受け取る。
3. **2-Tier IA & 情報の引き算**
   - 構造は **トップ（`/`）→ 一覧（`/projects`, `/writing`）→ 詳細** の 2 階層のみ。ヘッダーは左に戻りリンク 1 本（一覧は `← teduryu`、詳細は `← Projects` / `← Writing`、トップは代わりに見出し `teduryu`）、右に GitHub とメールのアイコン 2 つだけで、固定しない。フッターは置かない。一覧へはトップの見出しリンクから行く。`About` ページ・検索・テーマボタン・ナビ項目は置かない（ADR 0005・0006）。
   - キャッチフレーズ、ブログ UI 上の日付表示（`publishedAt` は並び替え・RSS 用の内部データのみ、`updatedAt` は持たない）、読了時間、種別ラベル、プロジェクト一覧のメタ列、ステータスドット、`Active:`/`Stack:` 帯、枠付きバッジを追加しない。
   - セクション間は余白で区切り、リスト外枠線を引かない。一覧の項目は薄い面（`--bg-subtle` の角丸）で区切り、左右端は本文カラムと揃える。UX アフォーダンス（行ホバー、右端 `→`、上部と末尾の戻りリンク）は維持する。所属・紹介文・一覧の説明文・タグ・パンくず・トップの「すべて見る」は載せない（ADR 0004）。
4. **Build-Time Rendering Only & Pure Strict CSP**
   - コードハイライト（Expressive Code）、数式（KaTeX の MathML 出力、全記事で有効）、OGP（Satori + Resvg + BudouX、`export const prerender = true;` 必須、TTF/OTF は `src/assets/fonts/` に分離）、RSS、`llms.txt` はすべてビルド時生成とする。
   - 図解は静的 SVG を同ディレクトリに Colocation する（ビルド時 Chromium 依存の Mermaid 等を無断追加しない）。
   - Astro v6 Built-in CSP を前提とし、外部 CDN スクリプト・`unsafe-inline`・`wasm-unsafe-eval` を要求する実装を禁止する。

## 2. Progressive Disclosure（詳細ドキュメント・Playbooks）

タスクに応じて必要なドキュメント・スクリプトだけを読み込むこと。

| 目的                                                | 参照先                                                 |
| :-------------------------------------------------- | :----------------------------------------------------- |
| 全体設計・スキーマ・CSS トークン・CSP・Workers 設定 | `ARCHITECTURE.md`                                      |
| 設計判断の背景（なぜ作らないか）                    | `docs/adr/`                                            |
| 記事・プロジェクト執筆の文体・AI 臭排除・機密基準   | `docs/EDITORIAL.md`                                    |
| クラウドエージェント × `gh` CLI 標準開発ループ      | `docs/playbooks/remote-dev.md`                         |
| 新規記事 / 新規プロジェクト記録の作成手順           | `docs/playbooks/new-post.md` / `new-project.md`        |
| 独立 PR 監査 / サイト包括監査手順                   | `docs/playbooks/review-pr.md` / `audit-site.md`        |
| 見た目を変えないリファクタリングの確かめ方          | `docs/playbooks/refactor.md`                           |
| クローン直後の環境構築 / 現状スナップショット取得   | `scripts/bootstrap.sh` / `scripts/context-snapshot.sh` |

## 3. ツールチェインと標準コマンド

Node.js 24 LTS と `pnpm` を使用（`npm` / `yarn` 禁止）。Lint / Format は **Biome v2.6 一本**（Prettier / ESLint 禁止、`.astro` 誤検知は `biome.jsonc` の `overrides` で制御）。

| 目的                                        | コマンド                                   |
| :------------------------------------------ | :----------------------------------------- |
| 初回セットアップ（VM クローン直後）         | `bash scripts/bootstrap.sh`                |
| リポジトリ現状スナップショット              | `bash scripts/context-snapshot.sh`         |
| Lint & Format 検証 / 自動修正               | `pnpm lint` / `pnpm format`                |
| 型・Astro テンプレート検査                  | `pnpm typecheck`                           |
| 静的ユニット・設計・記事監査テスト          | `pnpm test:unit`                           |
| 本番ビルド / ビルド後 `dist/` 監査          | `pnpm build` / `pnpm test:postbuild`       |
| **PR 作成前の必須一括ゲート（VM 内）**      | **`pnpm verify`**                          |
| E2E / a11y テスト（GitHub Actions CI 実行） | `pnpm test:e2e`                            |
| リファクタリング前後の dist 比較            | `pnpm dist:baseline` / `pnpm dist:compare` |
| 計算後スタイルの基準比較（CI、ラベル付き）  | `pnpm test:style`                          |

## 4. 非自明な責務境界と機密ガードレール

- `content/posts/YYYY-MM-DD-slug/index.mdx` は `generateId` で日付を剥がし `/writing/slug` とする。公開予定の記事 PR は `draft: false` で作成し、プレビュー確認後にマージ公開する（`draft: true` は未完成の仕掛かり記事専用）。
- `src/config/site.ts` が URL（`SITE_URL`）・名義・連絡用メールアドレス（`contact.email`）・外部リンクの単一ソース。コンポーネントや記事に本名・ドメイン・個人連絡先を直書きしない（掲載する連絡先は `contact.email` の 1 件だけ）。
- `visibility: 'private'` のプロジェクト紹介には、**機密実装・API キー・内部エンドポイント・未公開顧客情報・学内限定 URL** を絶対に記載しない（詳細は `docs/EDITORIAL.md`）。
- `src/lib/` は純粋関数のみとし、対応するテストを `tests/unit/` に書く。

## 5. リモート開発（クラウドエージェント × `gh`）厳守事項

1. **1 タスク ＝ 1 ブランチ ＝ 1 PR**：必ず `feat/*`, `fix/*`, `post/*`, `project/*`, `chore/*` ブランチを切り、`gh pr create` で PR を作成する。
2. **禁止操作**：`main` への直接プッシュ、`git push --force`、AI による自己マージ（`gh pr merge`）、手動 `wrangler deploy`、Lefthook（`--no-verify`）のバイパスを禁止する。ブランチ保護の有無にかかわらず、これはエージェントの規律として守る。本番公開は `ci.yml` の成功後にだけ走る（ADR 0002）。
3. **保護ファイルの明示**：`public/_headers`, `wrangler.jsonc`, `src/config/site.ts`, `.github/workflows/*` を変更した場合は、PR 本文に必ず変更理由と影響範囲を明記する。
4. **文書より実装**：`ARCHITECTURE.md` などの文書と実装・テストが食い違っていたら、実装とテストを正とし、文書を直す PR を出す（文書に合わせて実装を変えない）。
5. **規約のコード化**：人間から **2 回指摘された規約** は Markdown への追記で済ませず、`tests/unit/` または `tests/postbuild/` に機械検証として追加する。

## 6. PR 作成前の完了チェックリスト（必須）

- [ ] `pnpm verify`（`lint` / `typecheck` / `test:unit` / `build` / `test:postbuild`）がエラー 0 で通る
- [ ] PR 本文（`.github/PULL_REQUEST_TEMPLATE.md`）に根拠・検証結果・機密チェック結果を記載した
- [ ] 設計原則（決めた例外のほかは 0 KB JS・システムフォント・OS に合わせた配色・CSS フレームワーク不使用・ゼロトラッキング・不要装飾なし・機密非混入）に違反していない
- [ ] PR 作成後、`gh pr checks` で CI（Playwright E2E・a11y）通過と Cloudflare Workers プレビュー URL を確認して人間へ報告する
