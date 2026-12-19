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


if command -v gh >/dev/null 2>&1; then
  echo ""
  echo "=== OPEN PRs ==="
  gh pr list --limit 10 2>/dev/null || true
  echo ""
  echo "=== OPEN ISSUES ==="
  gh issue list --limit 10 2>/dev/null || true
fi
