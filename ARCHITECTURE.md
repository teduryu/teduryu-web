# teduryu-web — Architecture & Reference Specification (v6)

`teduryu` の個人ホームページ（ポートフォリオ × 技術ブログ・メモのハイブリッドサイト）の設計仕様書。本リポジトリは公開（Public / All Rights Reserved）で運用しつつ、**2026年末時点における Web 標準・完全 Zero-Runtime-JS・エッジ配信・型安全・使い捨てのクラウド環境で動く AI エージェント × GitHub CLI（`gh`）によるリモート AI 駆動開発のモデルケース（リファレンス・アーキテクチャ）**として他プロジェクトにも横展開できる水準を目指して設計する。

> 本書は「確定仕様」ではなく、実装に合わせて更新する文書である。本書と実装・テストが食い違う場合は**実装とテストを正**とし、本書を直す PR を出す（ADR 0002）。機械で検証できる約束はテスト（`tests/`）に移していく。

## 1. コンセプトと設計原則

### 1.1 サイトの立ち位置とトーン

- **立ち位置**：対外的なポートフォリオ（インターン・共同開発・実績紹介）と、自由気ままに技術記事・メモを蓄積する個人基地のハイブリッド。
- **名義・所属ポリシー**：
  - 基本名義は `teduryu` とし、所属（大学・学院名）は載せない。`RYVEKT` へのリンクは置かない（ADR 0005）。
  - 本名は載せず、`teduryu` 名義で運用する（本名の切り替え設定は 2026-12-19 に廃止）。
- **ドメイン・公開・権利**：
  - 当面は Cloudflare の `*.workers.dev` で公開し、`SITE_URL`（環境変数＋`src/config/site.ts`）の差し替えのみで将来的に独自ドメインへ移行できる設計とする。
  - リポジトリは **Public**、コード・記事・画像を含め **All Rights Reserved** とする。
- **言語・プライバシー・連絡手段**：
  - 言語は**日本語のみ**（ナビや見出しに簡潔な英語を併用可）。
  - **完全ゼロトラッキング**（アクセス解析スクリプト・Cookie は一切導入しない）。
  - 連絡手段はヘッダー右の `GitHub` アイコンと、`src/config/site.ts` の `contact.email` に置いたメールアドレス 1 件（`mailto:` リンク）とし、問い合わせフォームやバックエンド API を持たない完全静的構成を維持する（ADR 0002）。

### 1.2 UI / UX の基本哲学（プロトタイプ検証済み）

- **OS に合わせた配色**：色は OS の明暗設定に合わせて切り替え、テーマ切替 UI は設けない（ADR 0008）。OKLCH のパレットをライトとダークの 2 組で持つ。
- **情報の徹底的な引き算**：キャッチフレーズ、ブログの公開日付・更新日付表示（`publishedAt` のみ並び替え・RSS 用の内部メタデータとして保持、`updatedAt` は持たない）、読了時間、`Article`/`Note` 種別ラベル、プロジェクト一覧のメタ列、ステータスドット、枠付きバッジなどのテックブログ的装飾をすべて排除する。
- **余白・軸・適度な罫線**：セクション間は罫線ではなく余白で区切る。リスト外枠線を排し、左右の垂直軸を本文カラムと 1px 単位で揃える。一覧の項目は罫線ではなく薄い面（`--bg-subtle` の角丸）で区切る。罫線は詳細ページ末尾の戻りリンクの上など最小限に留める。
- **タッチ端末**：ホバーの色は `@media (hover: hover)` の中だけで付ける（タップ後に色が残らないように）。小さなリンクやボタンは、見た目の位置を変えずに padding と負の margin で押せる高さを約 44px に広げる。記事の図解（SVG）は横長の図と縦長の図（`narrow`）の 2 枚を持ち、画面の幅が 44rem 未満では縦長の図を `<picture>` で出す。どちらも列の幅いっぱいに置き、縮めすぎず横スクロールにもしない（2026-12-20 Ryota が決定。12-19 の「幅 40rem で横スクロール」を置き換え）。押したときは `:active` で面や文字の色を変え、行の矢印と本文リンクの下線にはアクセントの色をいつも少し使う（同日 Ryota が決定）。ブロック数式も同じく縮めたり折り返したりせず、`div.math-display`（`src/lib/display-math.ts` がビルド時に付ける）の中で横スクロールにする（2026-12-19 Ryota が決定）。記事本文（`.prose`）は画面の幅によらず 16px（`1rem`）にする（同日 Ryota が決定）。
- **列と文字組み**：列の幅（`--measure-layout`）は本文の幅と同じ 39rem にし、ヘッダーのアイコン・本文・末尾の罫線の右端をそろえる（2026-12-20 Ryota が決定）。文字の大きさは `--text-xs`・`--text-sm`・`--text-base`・`--text-lg` とページの見出しの 5 段、太さは 400 と 600 だけ、角丸は 3 段にする（`architecture.test.ts` で検査）。和文と英数字の間は `text-autospace` に任せ、本文に手でスペースを入れない（同日 Ryota が決定、`content-audit.test.ts` で検査）。ページの見出し・一覧のタイトル・本文の h2/h3 は、ビルド時に BudouX で文節の切れ目に `<wbr>` を入れ（`src/lib/phrase.ts`）、`.phrase` で文節の途中では折り返さない。本文の段落は前から詰めて折り返し（`text-wrap: pretty` は Safari でまだ入る行も手前で折るので使わない）（2026-12-20 Ryota が iPhone で指摘）。両端そろえは、折れない行内コードの前で字の間が大きく開くので使わない。
- **迷いのない UX（明快なアフォーダンス）**：情報量はミニマムに保ちつつ、一覧項目の面とホバー、右端の `→`、ページ上部と詳細ページ末尾の戻りリンクにより、操作上の迷いをゼロにする。

### 1.3 4つの技術的理想（Core Principles）

1. **True Zero-Runtime-JS & Zero Web-Font Overhead**
   通常閲覧時のクライアント JS は **完全 0 KB**（例外はコードブロックのコピー処理と、Safari 向けの 1 KB の先読み（ADR 0007）、ページに降る雪（ADR 0011・0012））、本文フォントは **OS 標準システムフォント** を採用して外部フォント通信もゼロに抑える。インタラクションはすべて HTML / CSS 標準（View Transitions、Popover API、`<details>`、CSS `:has()`）で完結させる。
2. **Zero-Abstraction CSS**
   Tailwind CSS 等の外部 CSS フレームワークに依存せず、Cascade Layers・Nesting・OKLCH といった Web 標準 CSS と Astro の Scoped CSS のみで長寿命なスタイル基盤を構築する。
3. **Build-Time Heavy, Edge-Time Light**
   シンタックスハイライト、数式組版、OGP 画像生成、RSS、`llms.txt` 生成はすべてビルド時に完結させる。エッジからは最小サイズの静的 HTML / CSS / SVG のみを配信する。
4. **Content Portability & Tool-Agnostic AI Harness**
   すべての記事とプロジェクト記録は画像と同居（Colocation）した純粋な Markdown / MDX として `content/` 配下に独立させる。開発と記事執筆の双方を **使い捨てのクラウド環境（エフェメラル Linux VM）で動く AI エージェント ＋ `gh` CLI** で継続運用する前提のもと、無料枠の決定論的 CI とリポジトリ完結型の 3 層ハーネスで品質を維持する。

## 2. 情報設計（IA）と 2 階層ルーティング

重複導線と中身の薄い独立ページ（`About`）を廃し、**「トップ → 一覧 → 詳細」の明快な 2 階層構造**に一本化する。

- **ヘッダー**：左に戻りリンク 1 本、右に `GitHub` とメール（`mailto:`）のアイコン 2 つだけを置く（ADR 0005・0006）。トップは戻りリンクの代わりにサイト名の見出し `teduryu` を左に置き、アイコンと同じ行に並べる。一覧ページは `← teduryu`、詳細ページは `← Projects` / `← Writing`。固定（sticky）しない。アイコンには `aria-label` を付ける。トップの `Projects` / `Writing` の見出しが一覧へのリンクになる。
- **フッター**：置かない（ADR 0006）。RSS はリンクを出さず、`<head>` の `rel="alternate"` で知らせる。

| パス                 | 役割             | レンダリング | 備考                                                                                                |
| :------------------- | :--------------- | :----------- | :-------------------------------------------------------------------------------------------------- |
| `/`                  | トップページ     | Static       | `teduryu` 見出し、主要 Projects（任意サムネイル＋タイトル、ADR 0009）と最新 Writing（タイトルだけ） |
| `/projects`          | プロジェクト一覧 | Static       | 任意サムネイル＋タイトル＋要約のリスト（説明文・絞り込みなし、ADR 0009）                            |
| `/projects/[slug]`   | プロジェクト詳細 | Static       | タイトルと本文（見出し下の要約文なし）、静的 SVG 図解・補足 `<details>`、末尾に一覧戻り             |
| `/writing`           | 記事・メモ一覧   | Static       | 日付・読了時間なしの純粋なタイトル＋要約リスト（説明文・タグなし）                                  |
| `/writing/[slug]`    | 記事詳細         | Static       | タイトル・本文・Popover 脚注と末尾の脚注一覧・数式・コードブロック、末尾に一覧戻り                  |
| `/404`               | Not Found ページ | Static       | `wrangler.jsonc` の `not_found_handling: "404-page"` と連動                                         |
| `/rss.xml`           | RSS 2.0 フィード | Build-time   | `posts` コレクションから自動生成（`draft: false` のみ、内部 `publishedAt` を使用）                  |
| `/llms.txt`          | AI向けサイト索引 | Build-time   | サイト概要・主要プロジェクト・記事一覧の Markdown 索引                                              |
| `/og/[...slug].png`  | 動的OGP画像      | Build-time   | Satori + Resvg + BudouX で事前生成（`prerender = true` 必須）＋デフォルト画像フォールバック         |
| `/sitemap-index.xml` | サイトマップ     | Build-time   | `@astrojs/sitemap` による自動生成                                                                   |

## 3. 技術スタックと選定理由

| レイヤー         | 選定技術                                                                               | 選定理由                                                                                                       |
| :--------------- | :------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| フレームワーク   | **Astro v6**（Vite 7、`output: 'static'`）                                             | Zero-JS デフォルト、Content Layer API、Built-in CSP、将来の Live Content Collections 拡張性                    |
| ランタイム / PM  | **Node.js 24 LTS** + **pnpm**（`packageManager` 固定）                                 | Astro v6 の必須要件（Node 22.12+）。クラウド VM ごとの環境ブレを `.node-version` と `--frozen-lockfile` で排除 |
| スタイリング     | **Modern Vanilla CSS** + **Astro Scoped CSS** + **システムフォント**                   | 外部フレームワーク・Web フォント非依存。`@layer`・明暗連動の OKLCH・Popover API・`:has()` を標準仕様で活用     |
| 遷移・先読み     | **Cross-Document View Transitions** + **Speculation Rules**                            | JS ルーター（`<ClientRouter />`）を排除し、純粋な MPA のまま高速・滑らかな遷移を実現                           |
| コンテンツ表現   | **MDX** / **Expressive Code (Shiki)** / **KaTeX** / **静的SVG** / **BudouX**           | 完全ビルド時静的レンダリング。Chromium 依存を避けて静的 SVG を採用し、OGP の日本語改行品質を BudouX で担保     |
| インフラ         | **Cloudflare Workers + Static Assets**（`wrangler.jsonc`）                             | 初期は完全静的アセット配信のみ（アダプタ不要・無料・最速）。PR ごとにプレビュー URL を発行（`noindex` 付与）   |
| Lint / Format    | **Biome v2.6** 一本化（`biome.jsonc`）                                                 | 依存最小を貫き単一 Rust バイナリへ統一。`.astro` は `overrides` で実験的対応の誤検知を回避                     |
| 型検査           | **TypeScript (`strictest`)** + **`astro check`**                                       | `noUncheckedIndexedAccess` を含む厳格な型安全性と `.astro` テンプレート検証                                    |
| テスト・監査     | **Vitest**（単体・設計・記事・ビルド後監査）+ **Playwright**（CI 専用 E2E / a11y）     | VM 内の高速検証（`pnpm verify`）と CI 上のブラウザ検証（E2E・axe・横溢れ検知）を責務分離                       |
| リモート開発基盤 | **クラウド AI エージェント**（特定ツール非依存）+ **GitHub CLI (`gh`)** + **Lefthook** | 無料枠の決定論的 CI に徹し、AI の独立セカンドオピニオン監査は必要なときだけ別セッションで実施                  |

## 4. ディレクトリ構成と責務境界

```text
.
├── .github/
│   ├── PULL_REQUEST_TEMPLATE.md  # AI が gh pr create 時に埋める標準 PR テンプレート
│   └── workflows/
│       ├── ci.yml                # verify + 保護ファイル検知 + Playwright E2E/a11y
│       └── deploy.yml            # Cloudflare Workers（ci.yml 成功後に呼ばれる。PR Preview URL コメント + noindex / main 本番）
├── content/                      # フレームワーク非依存の純粋コンテンツ資産（画像 Colocation）
│   ├── posts/
│   │   └── 2026-12-18-hello/
│   │       ├── index.mdx         # 記事本文（URLは /writing/hello に正規化）
│   │       └── diagram.svg       # 記事固有の図解・画像
│   └── projects/
│       └── taisho-norikae/
│           ├── index.mdx         # プロジェクト詳細（URLは /projects/taisho-norikae）
│           └── arch.svg          # 構成図・スクリーンショット
├── docs/
│   ├── EDITORIAL.md              # AI 記事執筆憲法・文体・機密ライン
│   ├── adr/                      # 軽量 Architecture Decision Records（セッション横断の設計記憶）
│   │   └── 0001-light-only-zero-js.md
│   └── playbooks/                # Progressive Disclosure 用オンデマンド手順書（ツール非依存）
│       ├── remote-dev.md         # クラウドエージェント × gh CLI 標準開発ループ
│       ├── new-post.md           # 記事作成手順
│       ├── new-project.md        # プロジェクト記録作成手順
│       ├── review-pr.md          # 独立セッションによるセカンドオピニオン PR 監査手順
│       └── audit-site.md         # 定期的な設計・記事品質監査手順
├── public/
│   ├── _headers                  # Cloudflare Workers 静的配信用セキュリティ・キャッシュヘッダ
│   ├── robots.txt
│   ├── favicon.svg
├── scripts/
│   ├── bootstrap.sh              # VM クローン直後の冪等セットアップ（Node確認・corepack・依存導入・lefthook）
│   └── context-snapshot.sh       # 既存記事・プロジェクト・直近コミット・Issue/PR を一括取得
├── src/
│   ├── assets/
│   │   └── fonts/                # OGP 生成専用（Satori 用 BIZ UDPGothic の完全版 TTF と OFL.txt。配信はしない）
│   ├── components/
│   │   ├── ui/                   # ItemRow, ItemList（一覧）, Icon（ヘッダーのアイコン）, Snow（ページに降る雪）
│   │   └── mdx/                  # Callout, Figure, Footnote（ページ側の <Content components> で渡す。記事では import しない）
│   ├── config/
│   │   └── site.ts               # サイトURL・名義・連絡先・外部リンクの単一ソース
│   ├── layouts/
│   │   ├── BaseLayout.astro      # head, ヘッダー（戻りリンク・アイコン 2 つ）, SEO/JSON-LD, Speculation Rules（テーマJS・Webフォントなし）
│   │   ├── DetailLayout.astro    # 詳細ページ共通の見出し・本文・末尾戻り導線
│   │   ├── ListLayout.astro      # 一覧ページ共通の戻りリンクと見出し
│   │   ├── PostLayout.astro      # 記事（JSON-LD BlogPosting）
│   │   └── ProjectLayout.astro   # プロジェクト（外部リンク）
│   ├── lib/                      # 純粋関数（Vitest 対象）
│   │   ├── code-blocks.ts        # Expressive Code の <pre> に tabindex を付けるプラグイン
│   │   ├── content.ts            # ソート・draft 除外ロジック
│   │   ├── display-math.ts       # ブロック数式を横スクロール枠で包む rehype プラグイン
│   │   ├── endnotes.ts           # <Footnote> を記事末尾の脚注一覧にも出す rehype プラグイン
│   │   ├── hast.ts               # rehype プラグインが使う HTML の木の型と巡回
│   │   ├── math.ts               # 雪の計算で何度も使う関数
│   │   ├── og.ts                 # Satori + Resvg + BudouX OGP PNG 生成ロジック
│   │   ├── phrase.ts             # BudouX で見出し・タイトルを文節で折り返す（<wbr> と rehype プラグイン）
│   │   ├── routes.ts             # サイト内 URL の単一ソース（直書きはテストで禁止）
│   │   ├── schema.ts             # コンテンツの Zod スキーマと、そこから取り出す型
│   │   ├── slug.ts               # ディレクトリ名から slug を作る正規化関数
│   │   ├── snow-bed.ts           # 積もった雪の形（厚みの並び）を足す・削る・ならす
│   │   ├── snow-caps.ts          # 見出し・リンクの文字やアイコンの上に積もる雪の形
│   │   └── touch-icon.ts         # iPhone のホーム画面用アイコン（apple-touch-icon）の PNG 生成
│   ├── pages/
│   │   ├── index.astro
│   │   ├── 404.astro
│   │   ├── projects/
│   │   │   ├── index.astro
│   │   │   └── [slug].astro
│   │   ├── writing/
│   │   │   ├── index.astro
│   │   │   └── [slug].astro
│   │   ├── og/[...slug].png.ts
│   │   ├── apple-touch-icon.png.ts  # ホーム画面用アイコン（ビルド時に PNG を作る）
│   │   ├── rss.xml.ts
│   │   └── llms.txt.ts
│   ├── scripts/                  # ブラウザで動く JS（予算は dist-audit で検査）
│   │   ├── prefetch.ts           # Safari 向けの先読み（ADR 0007）
│   │   └── snow/                 # ページに降る雪（ADR 0011・0012）。load.ts が入口、scene.ts が本体
│   ├── styles/
│   │   ├── main.css              # @layer 宣言とインポート順の単一エントリ
│   │   ├── reset.css             # @layer reset
│   │   ├── tokens.css            # @layer tokens (OKLCH のライト・ダーク, システムフォント, space)
│   │   ├── base.css              # @layer base (html, body, focus-visible)
│   │   ├── prose.css             # @layer prose (MDX本文タイポグラフィ)
│   │   ├── transitions.css       # @view-transition, 遷移アニメーション（層の外）
│   │   └── utilities.css         # .tap-target（タップ領域）
│   └── content.config.ts         # Astro v6 Content Layer スキーマ定義
├── tests/
│   ├── unit/
│   │   ├── architecture.test.ts  # 静的設計 Fitness Functions（禁止依存・CSS色・ヘッダ・prerender）
│   │   ├── content-audit.test.ts # 記事品質・見出し・Colocation画像・数式・機密/DENYLIST・AI定型句
│   │   └── *.test.ts             # src/lib/ の純粋関数テスト
│   ├── postbuild/
│   │   └── dist-audit.test.ts    # ビルド後 dist/ 監査（0 KB JS 予算・Expressive Code 上限・必須生成物）
│   └── e2e/                      # Playwright E2E・a11y・横溢れ検証（GitHub Actions CI 実行）
├── .node-version
├── AGENTS.md                     # AI エージェント常時読込規約（200行以内・単一ソース）
├── ARCHITECTURE.md               # 本ドキュメント
├── astro.config.mjs
├── biome.jsonc
├── lefthook.yml
├── package.json
├── tsconfig.json
└── wrangler.jsonc
```

## 5. コンテンツスキーマ設計

`src/content.config.ts` で Astro v6 の `glob()` ローダーと Zod スキーマを用い、ビルド時にメタデータの欠落・型不整合を遮断する。ディレクトリ名の日付プレフィックス（`YYYY-MM-DD-`）は `generateId` で剥がし、URL をクリーンな `/writing/[slug]` に正規化する。`publishedAt` は並び替え順と RSS 生成のためだけに保持し、UI には表示しない（`updatedAt` は持たない）。

スキーマ本体は `src/lib/schema.ts` に置き、`src/content.config.ts` はローダーとスキーマを結ぶだけにする。型（`PostData`・`ProjectData`・`ProjectLinks`）は `z.infer` でスキーマから取り出し、`src/lib/content.ts` やレイアウトで同じ形を手で書き直さない。

- `posts`：`title`・`description`（必須）、`publishedAt`（日付）、`draft`（既定 `false`）。
- `projects`：`title`・`summary`（必須）、`visibility`（`public` / `private`）、`featured`（既定 `false`）、`order`（既定 100）、`links`（`repo`・`demo`・`website`）、`thumbnail`・`thumbnailDark`（任意、一覧のみ表示・`thumbnailDark` 単体は不可、ADR 0009）。`visibility: 'private'` では `links.repo` を書けない（訪問者には 404 になるため）。

### 公開フローと `draft` の扱い（シンプル PR 型）

- **公開予定の記事 PR**：PR 作成時点で `draft: false` とし、Cloudflare Workers の PR プレビュー URL（`noindex` 付き）でそのまま実機確認し、マージで即本番公開する。
- **`draft: true` の用途**：本当に未完成の仕掛かり記事を `main` に置いておく場合のみ使用する。`astro build`（`import.meta.env.PROD === true`）時は本番・プレビューを問わず必ず除外し、`pnpm dev` のみでプレビュー可能とする。
- **将来の動的拡張ポイント**：再ビルド不要のコンテンツや動的機能が必要になった段階で、`@astrojs/cloudflare` アダプタと Cloudflare D1 バインディングを導入し、`src/content.config.ts` に Astro v6 の `defineLiveCollection` を追加する。

## 6. デザインシステムとモダン CSS アーキテクチャ

### 6.1 Cascade Layers の厳格な順序

`src/styles/main.css` でレイヤー順序を単一宣言し、詳細度の競合を構造的に排除する。コンポーネント固有スタイルは Astro の Scoped `<style>` に閉じ込める。

```css
@layer reset, tokens, base, prose, utilities;
```

### 6.2 OKLCH トークンとシステムフォント設計

知覚的に均一な明度（L）を持つ OKLCH でライトとダークの 2 組のパレットを定義し（ダークは `@media (prefers-color-scheme: dark)` の中で値だけを入れ替える。ADR 0008）、本文は OS 標準のシステムフォントでゼロ通信・高速表示を実現する。

値は `src/styles/tokens.css` を正とし、ここには写さない（写しは実装とずれる元になるため）。トークンは次のまとまりで持つ。

- 文字：`--font-sans`（システムフォント）、`--font-mono`、`--font-size-page-title`（一覧・詳細の見出し）
- 色：面（`--bg-*`）、文字（`--fg-*`）、線（`--border-*`）、`--accent`。CSS 変数を読めない Satori と Expressive Code は `src/config/palette.ts` から受け取る
- 角丸：`--radius-xs`〜`--radius-xl`（3・4・6・8・10px）
- 動き：`--duration-fast`（ホバーなどの色の切り替え）
- 寸法：`--measure-layout`・`--measure-prose`・`--gutter`・`--space-section`

CSS と `<style>` の中の色・角丸・`transition` の時間は直書きせず、トークンを使う（`tests/unit/architecture.test.ts` で検査）。小さなリンクのタップ領域を広げる `.tap-target` は `src/styles/utilities.css`（`@layer utilities`）に置く。`transitions.css` だけは、ブラウザ既定の遷移アニメーションを上書きするためにどの層にも入れない。

### 6.3 対象ブラウザとプログレッシブ・エンハンスメント基準

対象ブラウザは **最新 2 世代の Chrome / Safari / Firefox** とする。実験的 Web 標準はすべてプログレッシブ・エンハンスメントとして設計し、非対応ブラウザでも機能・可読性を一切損なわない。

| 機能                               | 対応ブラウザでの挙動                     | 非対応ブラウザでの劣化（Fallback）                                 |
| :--------------------------------- | :--------------------------------------- | :----------------------------------------------------------------- |
| Cross-Document View Transitions    | 0.1 秒の短いクロスフェード遷移           | 標準の即時 MPA 遷移                                                |
| Speculation Rules API              | ホバー／表示領域内リンクの事前読込       | Safari などは `prefetch.ts` が表示中のリンク先を fetch（ADR 0007） |
| Popover API（脚注）                | ボタンで脚注を画面中央に開く             | 記事末尾の脚注一覧を読む（印刷・リーダー表示でも同じ）             |
| `interpolate-size: allow-keywords` | `<details>` の滑らかな高さアニメーション | 標準の即時開閉                                                     |

### 6.4 タイポグラフィと SEO 基本要素

- **組版**：見出しは `text-wrap: balance` と `font-feature-settings: "palt"`、本文は前から詰めて折り返す（`text-wrap: pretty` は使わない）。
- **URL の形**：サイト内の URL は末尾スラッシュありに統一する（`astro.config.mjs` の `trailingSlash: 'always'`）。canonical・RSS・`llms.txt` と同じ形にそろえ、Workers の `auto-trailing-slash` によるリダイレクトを挟まない。`tests/postbuild/dist-audit.test.ts` で検証する。
- **SEO / 構造化データ**：検索に載せるページに `canonical` URL（404 のような `noindex` のページには付けない）、`og:site_name`、明暗それぞれの `theme-color`、OGP メタタグ（未生成時は `/og-default.png` へフォールバック）、JSON-LD（トップは `Person`、記事は `BlogPosting`）を自動出力する。

## 7. ブログ表現・ビルドパイプラインと純粋 Strict CSP

| 機能                   | 実装方式                                                                         | クライアント JS / 注意点                                                         |
| :--------------------- | :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| コードブロック         | `astro-expressive-code`（Shiki ベース、行ハイライト・diff・コピー）              | コピー処理のみ極小（上限 5 KB）。Built-in CSP でハッシュ自動許可                 |
| 数式                   | `remark-math` + `rehype-katex`（MathML 出力のため KaTeX CSS 不要、全記事で有効） | 0 KB                                                                             |
| 図解・アーキテクチャ図 | 静的 SVG（淡い背景面 `--bg-subtle` 上に配置）                                    | 0 KB。将来必要時のみ `rehype-mermaid` を検討                                     |
| 動的 OGP               | `src/pages/og/[...slug].png.ts`（`export const prerender = true` 必須）          | 0 KB。Satori 用 TTF（完全版、配信しない）＋BudouX で日本語の自然な文節改行を実現 |
| AI 索引                | `src/pages/llms.txt.ts` でサイト概要・プロジェクト・記事一覧を出力               | 0 KB                                                                             |

### 7.1 純粋な Strict CSP と HTTP セキュリティヘッダ

- **Built-in CSP（`astro.config.mjs`）**：検索機能（WASM）もテーマ初期化インラインスクリプトも存在しないため、`unsafe-inline` も `wasm-unsafe-eval` も不要な**純粋な Strict CSP** を Astro v6 の自動ハッシュ計算だけで実現する。
- **HTTP ヘッダ（`public/_headers`）**：Cloudflare Workers Static Assets から以下のレスポンスヘッダを配信する。PR プレビュービルド時のみ `deploy.yml` で `dist/_headers` に `X-Robots-Tag: noindex` を追記し、プレビュー URL の検索エンジン誤登録を防ぐ。

```text
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/_astro/*
  Cache-Control: public, max-age=31536000, immutable
```

## 8. 開発環境・品質ゲート・デプロイ

### 8.1 Cloudflare Workers 設定（`wrangler.jsonc`）

Phase 1〜3 は完全静的サイト（`output: 'static'`）として `@astrojs/cloudflare` アダプタを入れずに最小構成で配信する。

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "teduryu-web",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./dist",
    "html_handling": "auto-trailing-slash",
    "not_found_handling": "404-page"
  },
  "observability": {
    "enabled": true
  }
}
```

### 8.2 Biome v2.6 一本化と `.astro` 対策（`biome.jsonc`）

- `preset: "recommended"`、スペース 2 インデント、シングルクォート、末尾カンマあり、Import 自動ソートを統一する。
- `.astro` ファイルは Biome v2.6 では実験的サポートのため、`overrides` で `**/*.astro` に対しフロントマター変数の誤検知（`noUnusedVariables` / `noUnusedImports`）を緩和し、テンプレートの型・未使用検証は `astro check` に委ねる。

### 8.3 標準スクリプトと品質ゲート（VM 内検証 vs. CI 検証の責務分離）

クラウドエージェントのエフェメラル VM 内ではブラウザ導入を省いて高速・確実に検証し、Playwright E2E / アクセシビリティ検証はキャッシュ済みの GitHub Actions CI に集約する。

| スクリプト            | 実体コマンド                                                                                   | 実行場所・タイミング                                                                 |
| :-------------------- | :--------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- |
| `pnpm lint`           | `biome check .`                                                                                | Lefthook (`pre-commit`) / `verify` / CI                                              |
| `pnpm format`         | `biome check --write .`                                                                        | 手動・編集時                                                                         |
| `pnpm typecheck`      | `astro check && tsc --noEmit`                                                                  | Lefthook (`pre-push`) / `verify` / CI                                                |
| `pnpm test:unit`      | `vitest run tests/unit`                                                                        | Lefthook (`pre-push`) / `verify` / CI（静的 Fitness Functions・Content Linter 含む） |
| `pnpm build`          | `astro build`                                                                                  | `verify` / CI / デプロイ                                                             |
| `pnpm test:postbuild` | `vitest run tests/postbuild`                                                                   | `verify` / CI（`dist/` の 0 KB JS 予算・Expressive Code 上限・必須生成物検証）       |
| `pnpm verify`         | `pnpm lint && pnpm typecheck && pnpm test:unit && pnpm build && pnpm test:postbuild`           | **PR 作成前の必須単一ゲート（VM 内実行）**                                           |
| `pnpm test:e2e`       | `playwright test`（`wrangler dev` のビルド済み成果物に対して実行）                             | GitHub Actions CI                                                                    |
| `pnpm dist:baseline`  | `bash scripts/build-baseline.sh`（基準ブランチを別の作業ツリーでビルドし `.baseline/dist` へ） | リファクタリング時・CI（ラベル `no-visual-change`）                                  |
| `pnpm dist:compare`   | `node scripts/compare-dist.ts .baseline/dist dist`（ハッシュをそろえて差分を出す）             | リファクタリング時・CI（同上、結果は報告のみ）                                       |
| `pnpm test:style`     | `playwright test -c playwright.style.config.ts`（全ページの計算後スタイルを基準と比較）        | GitHub Actions CI（ラベル `no-visual-change` の PR だけ）                            |

- **GitHub Actions（無料枠完結の決定論的パイプライン）**：
  - `ci.yml`：全 PR で `pnpm verify`（CI Secret `DENYLIST_PATTERNS` による機密ワード検査を含む）→ 保護ファイル変更アラート → `pnpm test:e2e`（2 階層遷移・ヘッダーのアイコン 2 つとフッターなし・OGP メタ・404・図の横スクロール・本文 16px・横スクロール溢れ検知（スマホ幅では 320〜430px の 4 幅）・スマホ幅のタップ領域（高さ 40px 以上）・`@axe-core/playwright` WCAG 違反 0 をデスクトップ幅とスマホ幅の両方で、再試行で通った失敗も失敗として扱う、壊れやすいピクセル完全一致スナップショットは持たない）を実行。
  - ラベル `no-visual-change` の PR では、続けて基準ブランチを作り直し、`dist/` の差分（報告のみ）と全ページの計算後スタイルの一致（不一致なら失敗）を確かめる（`docs/playbooks/refactor.md`）。
  - `deploy.yml`：単独では動かず、`ci.yml` の検査ジョブが**すべて成功した後にだけ** `ci.yml` から呼ばれる（`workflow_call`）。検査に通った `dist/` をそのまま受け取り、作り直さない。PR 時は `dist/_headers` に `X-Robots-Tag: noindex` を追記した上で `wrangler versions upload` でプレビュー URL を発行・PR コメント投稿、`main` マージ時に `wrangler deploy` で本番自動デプロイ。

## 9. AI ハーネス設計（クラウドエージェント × `gh` CLI ネイティブ構成）

本リポジトリは「サイト開発から記事執筆まですべてクラウド環境の AI エージェントと GitHub CLI（`gh`）でリモート運用する」ことを前提とし（使うツールは Claude Code・Antigravity など入れ替わり得る）、特定ローカルツールや有料 CI API に依存しない **リポジトリ完結型の 3 層ハーネス** を採用する。

### 9.1 Information Layer（Progressive Disclosure とセッション横断記憶）

- **常時読込の最小化（200 行以内）**：`AGENTS.md` にはコードから推測できない制約・コマンド・ポインタのみを記載する。
- **ツール非依存の Playbooks（`docs/playbooks/`）**：`remote-dev.md`・`new-post.md`・`new-project.md`・`review-pr.md`・`audit-site.md` に手順を分離し、該当タスク時のみ読み込む。
- **動的コンテキストの一括取得（`scripts/context-snapshot.sh`）**：1 コマンドで直近コミット、既存記事・プロジェクトの一覧、オープン中の Issue / PR（`gh`）を取得する。
- **セッション横断の記憶媒体**：クラウド VM はタスク終了で破棄されるため、継続的な課題・判断・作業中状態はすべて **GitHub Issue / PR / `docs/adr/`** に残す。並列作業は **「1 タスク ＝ 1 ブランチ ＝ 1 PR」** で分離する。

### 9.2 Execution Layer（決定論的ゲートとリモート安全装置）

- **冪等ブートストラップ（`scripts/bootstrap.sh`）**：`gh repo clone`（`--depth=50`）直後に Node 24 確認・`pnpm` 準備（`corepack` フォールバック含む）・`pnpm install --frozen-lockfile`・`lefthook install` を 1 コマンドで完了させる。
- **Lefthook + 単一ゲート `pnpm verify`**：`git commit` / `git push` 時に `lefthook.yml` が必ず発火し、PR 作成前に `pnpm verify` でビルド後テストまで一括検証する。
- **リモート操作の絶対禁止事項**：公開リポジトリでは `main` のブランチ保護・ルールセットを有効化できるが、設定に頼らず規律としても守る（ADR 0002 を公開移行に合わせて更新）。AI エージェントによる `main` への直プッシュ、`--force`、自己マージ（`gh pr merge`）、手動 `wrangler deploy`、`--no-verify` はエージェントの規律として禁止する。機械的な守りは「マージの手前」ではなく「公開の手前」に置き、`main` が壊れても CI が通らない限り本番に出ない（`deploy.yml` は `ci.yml` の成功後にだけ動く）。

### 9.3 Feedback Layer（審美眼のテストコード化とオンデマンド独立監査）

- **「2 回注意した規約はテストコードにする」**：
  - `tests/unit/architecture.test.ts`：禁止依存、CSS / `<style>` ブロック内の OKLCH 規約（ダーク用の指定は `tokens.css` だけ）、`About`/検索/解析の非混入、`og` の `prerender = true`、`public/_headers` の必須セキュリティヘッダを検証。
  - `tests/unit/content-audit.test.ts`：ディレクトリ命名（`YYYY-MM-DD-slug`）、見出し階層、MDX 画像の非空 `alt` と同ディレクトリ実在確認、廃止した `math` フラグの非混入、AI 定型句、シークレット形式、および CI Secret（`DENYLIST_PATTERNS`）による非公開ワード検査を実行。
  - `tests/postbuild/dist-audit.test.ts`：ビルド後の `dist/` を走査し、通常ページの **0 KB JS**・コード記事ページの Expressive Code 上限・雪を載せるページと大きさ・必須生成物（`index.html`, `404.html`, `rss.xml`, `llms.txt`）を検証。
- **オンデマンド独立監査**：重要な設計変更や公開前記事でセカンドオピニオンが欲しいときは、執筆・実装セッションとは別のエージェントセッションで `docs/playbooks/review-pr.md` を実行し、`gh pr diff` を客観監査させる（Actions 側の LLM 課金ゼロ）。

## 10. 実装ロードマップ

| フェーズ                                    | スコープ                                                                                                                                                                                                                                                                                      | 完了条件                                                                                                                                                            |
| :------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Phase 1: 基盤＆リモート AI ハーネス構築** | Private リポジトリ作成、GitHub Secrets 設定、Astro v6 (`output: 'static'`)、Biome (`overrides` 含む)、Lefthook、`scripts/`、Vitest（`unit` + `postbuild`）、Playwright、`wrangler.jsonc`、`public/_headers`、`docs/`（`EDITORIAL.md`, `playbooks/`, `adr/`）、CI/CD（`ci.yml`, `deploy.yml`） | 空のベースレイアウトと `404.astro` が PR 経由でプレビュー発行（`noindex` 付き）→マージで `*.workers.dev` に自動デプロイされ、`pnpm verify` と全 CI ゲートが緑になる |
| **Phase 2: デザイン＆コアページ**           | ライト専用 OKLCH トークン、システムフォント、2 階層ナビ、Top / Projects（`:has()` フィルタ）/ Writing（静的タグページ）、View Transitions（フィルタとタグはのちに ADR 0004 で外した）                                                                                                         | プロトタイプ準拠のミニマム UI、axe 違反 0、横溢れ 0、非対応ブラウザでの劣化挙動、Lighthouse 全項目 98〜100 を確認                                                   |
| **Phase 3: ブログ拡張＆初回コンテンツ**     | MDX コンポーネント、Expressive Code、KaTeX、Satori + BudouX OGP（TTF フォント）、RSS、`llms.txt`、`docs/playbooks/` 経由での初回プロジェクト・記事 PR 投入                                                                                                                                    | すべてのモデルケース要件とクラウドエージェント × `gh` リモート運用ループが稼働した状態で初回公開を完了                                                              |
