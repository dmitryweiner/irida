#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
gh api user --jq .login
if [ ! -e .git ]; then git init -b main; fi
if git remote get-url origin >/dev/null 2>&1; then
  echo 'origin already exists. Check git remote -v before pushing.'
  exit 1
fi
git add -- .gitignore .github/workflows/ci.yml README.md README.ru.md SECURITY.md PLAN.md index.html package.json package-lock.json tsconfig.json wrangler.jsonc playwright.config.ts src public migrations tests worker scripts
if ! git diff --cached --quiet; then
  git commit -m 'Build Irida text messenger with optional hybrid encryption and QR key transfer'
fi
gh repo create irida --private --description "Irida messenger" --source=. --remote=origin --push
