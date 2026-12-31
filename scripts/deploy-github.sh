#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <repo-url> [version]"
  exit 1
fi

REPO_URL="$1"
VERSION="${2:-v1.0.0}"

echo "1/5 Running strict typecheck and test suite..."
npm run verify
npm run build

echo "2/5 Initializing Git repository..."
if [[ ! -d ".git" ]]; then
  git init
fi
git add .
if [[ -n "$(git status --porcelain)" ]]; then
  git commit -m "chore(release): publish VeriMem ${VERSION}"
fi

echo "3/5 Pushing main branch to GitHub..."
git branch -M main
if git remote | grep -qx "origin"; then
  git remote set-url origin "$REPO_URL"
else
  git remote add origin "$REPO_URL"
fi
git push -u origin main

echo "4/5 Creating and pushing release tag ${VERSION}..."
git tag -f "$VERSION"
git push -f origin "$VERSION"

echo "5/5 Publishing GitHub Release (if gh CLI is installed)..."
if command -v gh >/dev/null 2>&1; then
  gh release create "$VERSION" --title "VeriMem ${VERSION} — Initial Public Release" --notes-file "RELEASE_NOTES_v1.0.0.md"
  echo "GitHub Release ${VERSION} published!"
else
  echo "GitHub CLI (gh) not found. Create release manually on GitHub using RELEASE_NOTES_v1.0.0.md."
fi
