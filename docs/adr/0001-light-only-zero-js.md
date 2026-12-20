# ADR 0001: Light-Only Palette, System Fonts, True Zero-Runtime-JS, and 2-Tier IA

- **Status**: Accepted（1 は ADR 0008 で置き換え）
- **Date**: 2026-12-18

## Context

`teduryu-web` は個人ポートフォリオ兼技術メモサイトであり、同時に長期保守性の高い Web 標準モデルケースとして設計する。一般的な個人ブログでは、ダークモード切替・サイト内検索・Web フォント・多階層ナビがクライアント JS 肥大化と CSP 緩和（`unsafe-inline` / `wasm-unsafe-eval`）の主因となる。

## Decision

1. **ライトテーマ専用（`color-scheme: light`）** とし、OKLCH トークンの単一パレットに集中する。
2. **本文は OS 標準システムフォント** とし、外部 Web フォント通信を行わない。
3. **サイト内検索・テーマ切替・アクセス解析・独立 `About` ページを置かない**。これにより通常ページのクライアント JS を **完全 0 KB**、Astro v6 Built-in CSP を純粋な Strict CSP に保つ。
4. 情報設計は **トップ（`/`）→ 一覧（`/projects`, `/writing`）→ 詳細** の 2 階層に固定する。

## Consequences

- ページの初期表示と遷移が極めて高速になり、保守対象コードが最小化される。
- 将来的に検索や動的機能が必要になった場合は、新たな ADR を起票して明示的にトレードオフを合意した上で導入する。
