#!/usr/bin/env bash
set -euo pipefail

export PNPM_HOME="${PNPM_HOME:-$HOME/.local/share/pnpm}"
export PATH="$PNPM_HOME:$HOME/.npm-global/bin:$PATH"

if ! command -v pnpm >/dev/null 2>&1; then
  npm install -g pnpm@10
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 24 ]; then
  mkdir -p "$PNPM_HOME"
  pnpm env use --global 24
fi

echo "Node: $(node -v) | pnpm: $(pnpm -v)"
pnpm install --frozen-lockfile
pnpm exec lefthook install

echo "Bootstrap complete. Ready for development."
