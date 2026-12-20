#!/usr/bin/env bash
# 比べる基準になるビルド結果を作る。指定した版（既定は origin/main）を別の作業ツリーに取り出してビルドし、
# dist を出力先（既定は .baseline/dist）にコピーする。今の作業ツリーには触らない。
#
#   bash scripts/build-baseline.sh [版] [出力先]
#   pnpm build && node scripts/compare-dist.ts .baseline/dist dist
set -euo pipefail

REF="${1:-origin/main}"
OUT="${2:-.baseline/dist}"
ROOT="$(git rev-parse --show-toplevel)"
WORKTREE="$(mktemp -d "${TMPDIR:-/tmp}/teduryu-baseline-XXXXXX")"

cleanup() {
  git -C "$ROOT" worktree remove --force "$WORKTREE" >/dev/null 2>&1 || true
  rm -rf "$WORKTREE"
}
trap cleanup EXIT

git -C "$ROOT" worktree add --detach "$WORKTREE" "$REF" >/dev/null
echo "基準: $REF ($(git -C "$WORKTREE" rev-parse --short HEAD))"
(
  cd "$WORKTREE"
  pnpm install --frozen-lockfile --prefer-offline --ignore-scripts >/dev/null
  pnpm build >/dev/null
)

case "$OUT" in
  /*) OUT_ABS="$OUT" ;;
  *) OUT_ABS="$ROOT/$OUT" ;;
esac
rm -rf "$OUT_ABS"
mkdir -p "$(dirname "$OUT_ABS")"
cp -R "$WORKTREE/dist" "$OUT_ABS"
echo "基準の dist を $OUT に書き出しました。"
