#!/usr/bin/env bash
# Run this in your Mac Terminal (outside Cursor) if automated git init fails.
set -euo pipefail
cd "$(dirname "$0")"

ORIGIN="${1:-https://github.com/zhuxirui677/MOTS.git}"

if [[ ! -d .git ]]; then
  git init -b main
fi

git add -A
git status -s

if git diff --cached --quiet; then
  echo "Nothing new to commit (already clean)."
else
  git commit -m "Initial MOTS: Express, Prisma, Gemini, voice UI"
fi

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$ORIGIN"
else
  git remote add origin "$ORIGIN"
fi

echo "Pushing to $ORIGIN ..."
git push -u origin main

echo "Done. Repo: https://github.com/zhuxirui677/MOTS"
