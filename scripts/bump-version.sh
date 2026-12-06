#!/bin/sh
set -eu

case "$#:${1:-}" in
  1:patch|1:minor|1:major) ;;
  *) echo 'Usage: pnpm run version:bump <patch|minor|major>' >&2; exit 2 ;;
esac

cd "$(git rev-parse --show-toplevel)"
git ls-files --error-unmatch -- package.json >/dev/null
if [ -n "$(git status --porcelain -- package.json)" ]; then
  echo 'Commit or set aside pending package.json changes first.' >&2
  exit 1
fi

# Compute the bump in isolation so npm can only modify a disposable manifest.
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
cp package.json "$scratch/original"
cp package.json "$scratch/package.json"
(cd "$scratch" && npm version "$1" --no-git-tag-version --ignore-scripts --package-lock=false >/dev/null)
version=$(node -p 'require(process.argv[1]).version' "$scratch/package.json")
cmp -s "$scratch/original" package.json
cp "$scratch/package.json" package.json
if ! git commit --only -m "chore(release): bump version to v$version" -- package.json; then
  if cmp -s "$scratch/package.json" package.json; then
    cp "$scratch/original" package.json
  fi
  exit 1
fi
