# ADR 0010: 英語表示は切り替えボタンを置かず Accept-Language で自動切替する

- **Status**: Accepted
- **Date**: 2026-12-21

## Context

`teduryu-web` を英語表示にも対応させたいが、言語切り替えボタンや Cookie / `localStorage` による設定保存、クライアント JS での文言差し替えを入れると、ミニマルなヘッダー構成（ADR 0006）、完全ゼロトラッキング（ADR 0003）、クライアント JS 予算（ADR 0007）と食い違う。

ダークモード（ADR 0008）と同じく、OS・ブラウザ側の設定（`Accept-Language`）にそのまま合わせれば、切り替え UI もクライアント JS も Cookie も要らない。

## Decision

1. **言語切り替えボタン・Cookie・`localStorage`・クライアント JS は追加しない。** クライアント側の JS 予算（通常ページ 1 KB 以内、コードブロック含むページ 6 KB 以内）は変えない。
2. **日英すべてのページ・OG 画像・RSS・`llms.txt` をビルド時に静的生成する。** 英語記事は各記事ディレクトリに `index.en.mdx`（図解は `*-en.svg` / `*-en-narrow.svg`）として Colocation し、未翻訳の slug は日本語版へフォールバックする。
3. **Cloudflare Workers のエッジ（`src/worker.ts`）で `Accept-Language` を解釈し、同じ URL のまま対応言語の静的 HTML を返す。**
   - `ja` が優先される場合、またはヘッダー未指定・`*` のみは日本語を返す。
   - `en` が優先される場合、または日本語以外の言語環境では `/en/...` の静的 HTML を HTTP 200（404 時は `/en/404/`（`dist/en/404/index.html`）を HTTP 404）で返し、`Vary: Accept-Language` を付与する。
   - 静的アセット（`/_astro/*`・`/og/*`・画像等）は `run_worker_first` から除外し、Worker を経由せず直接配信する。
4. **2 階層の URL 構造（`/` → `/projects/`, `/writing/` → 詳細）と正規 URL を維持する。** サイトマップには正規 URL のみを載せる。

## Consequences

- ブラウザや OS の言語設定に応じて、リダイレクトや画面のちらつきなしに日本語・英語が切り替わる。
- 同じ URL を共有しても、読む人の言語設定に合わせた表示になる。
- 記事を追加・更新する際は、必要に応じて同ディレクトリに `index.en.mdx` と英語図解を添える。
- 将来カスタムドメインで Cloudflare の Cache Rules（Cache Everything 等）を導入する場合、標準プランの CDN は `Vary: Accept-Language` をキャッシュキーに含めないため、HTML は引き続き Worker 経由で出し分ける構成を維持する。
