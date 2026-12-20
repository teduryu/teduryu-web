# ADR 0007: Safari 向けに小さな先読みスクリプトと HTML の短いキャッシュを入れる

- **Status**: Proposed
- **Date**: 2026-12-20

## Context

iPhone の Safari でページを移ると、タップしてから画面が切り替わり始めるまでに止まって見える時間があった。Safari は Speculation Rules（`prerender`）にも `<link rel="prefetch">` にも既定で対応しないので、タップしてから次のページを通信で取りに行く。HTML は Workers の既定（`max-age=0, must-revalidate`）のため、一度見たページでも毎回サーバーに確かめに行っていた。ADR 0001 は通常ページのクライアント JS を 0 KB と決めていた。

## Decision

2026-12-20 に Ryota が選んだ（「キャッシュと先読みJS」）。

1. **ADR 0001 の「通常ページの JS 0 KB」に例外を 1 つ足す。** `src/scripts/prefetch.ts`（1 KB 以内、ビルド後はインラインの module script で CSP ハッシュ付き）を全ページに載せる。
2. スクリプトは Speculation Rules に対応するブラウザ（Chrome など）とデータセーバー時には何もしない。それ以外では、画面に入ったサイト内ページのリンクと、指が触れたリンクの先を `fetch` で取り、HTTP キャッシュに入れる。取るのは末尾スラッシュのページだけで、1 ページから最大 30 件まで。
3. **HTML などに `Cache-Control: public, max-age=300` を付ける**（`public/_headers` の `/*`）。`/_astro/*` は今までどおり 1 年の `immutable`（`! Cache-Control` で `/*` の値を外してから付け直す）。
4. 解析・追跡はしない。外部への通信もない（同じサイトのページだけを取る）。

## Consequences

- Safari でも、見えているリンクの先はタップ前に手元にあり、遷移がすぐ始まる。
- 公開した更新が、すでにサイトを開いている人には最大 5 分遅れて見えることがある。
- 通常ページの JS 予算は 1 KB、コードブロックのあるページは 5 KB＋1 KB になる（`tests/postbuild/dist-audit.test.ts`）。
- Safari が Speculation Rules に対応したら、このスクリプトは自動で何もしなくなる。そのときは削除を検討する。
