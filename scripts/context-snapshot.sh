#!/usr/bin/env bash
set -euo pipefail

echo "=== GIT STATUS & BRANCH ==="
git status --short --branch

echo ""
echo "=== RECENT COMMITS (10) ==="
git log --oneline -10 2>/dev/null || true

echo ""
echo "=== EXISTING POSTS (LATEST 15) ==="
ls -1 content/posts 2>/dev/null | tail -n 15 || true

echo ""
echo "=== EXISTING PROJECTS ==="
ls -1 content/projects 2>/dev/null || true

echo ""
echo "=== EXISTING TAGS ==="
node -e '
const fs = require("fs");
const path = require("path");
const postsDir = "content/posts";
if (!fs.existsSync(postsDir)) process.exit(0);
const tags = new Set();
for (const dir of fs.readdirSync(postsDir)) {
  const file = path.join(postsDir, dir, "index.mdx");
  if (!fs.existsSync(file)) continue;
  const fm = fs.readFileSync(file, "utf8").match(/^---\n([\s\S]*?)\n---/)?.[1] || "";
  const inline = fm.match(/^tags:\s*\[([^\]]*)\]/m);
  if (inline) {
    inline[1].split(",").map(s => s.trim().replace(/^["'\'']|["'\'']$/g, "")).filter(Boolean).forEach(t => tags.add(t));
  } else {
    const block = fm.match(/^tags:\s*\n((?:\s*-\s+.+\n?)+)/m);
    if (block) {
      block[1].split("\n").map(l => l.replace(/^\s*-\s+/, "").trim().replace(/^["'\'']|["'\'']$/g, "")).filter(Boolean).forEach(t => tags.add(t));
    }
  }
}
console.log([...tags].sort().join("\n"));
'

if command -v gh >/dev/null 2>&1; then
  echo ""
  echo "=== OPEN PRs ==="
  gh pr list --limit 10 2>/dev/null || true
  echo ""
  echo "=== OPEN ISSUES ==="
  gh issue list --limit 10 2>/dev/null || true
fi
