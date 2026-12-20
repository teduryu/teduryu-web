# 見た目を変えないリファクタリング Playbook

リファクタリング（出力や見た目を変えずにコードを整える変更）で、意図せず見た目が変わっていないかを確かめる手順。

1. ブランチを切る前に、基準のビルドを作る: `git fetch --depth=1 origin main && pnpm dist:baseline`（`.baseline/dist` にできる。作業ツリーには触らない）。
2. 変更後に `pnpm build && pnpm dist:compare` で HTML・CSS・画像の差分を見る。ハッシュ（`data-astro-cid-*`、`/_astro/` のファイル名、CSP の sha256）はそろえて比べるので、差分は中身の違いだけになる。
   - 部品をまとめると CSS の置き場所が変わり、dist には差分が出る。それが意図どおりかは次の手順で確かめる。
3. PR にラベル `no-visual-change` を付ける。CI が基準ブランチを作り直し、`pnpm test:style` で全ページ・全要素の計算後スタイルをデスクトップ幅とスマホ幅で比べる。1 つでも違えば落ちる。
   - 要素はクラス名ではなく DOM 上の位置で対応させるので、クラス名の付け替えでは落ちない。ホバー中などの状態は比べない。
   - 手元に Playwright の Chromium があれば、`pnpm dist:baseline && pnpm build && pnpm test:style` で同じことができる。
4. PR 本文に、dist の差分（なし / あり、ありなら何か）と、計算後スタイルの比較結果を書く。
