#!/bin/sh
# Regenerate package-lock.json (used by the Docker build) after changing dependencies.
# Runs in a clean temp dir because npm chokes on bun's node_modules layout.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
for f in package.json apps/api/package.json apps/web/package.json packages/shared/package.json; do
  mkdir -p "$tmp/$(dirname "$f")" && cp "$root/$f" "$tmp/$f"
done
(cd "$tmp" && npm install --package-lock-only --ignore-scripts)
cp "$tmp/package-lock.json" "$root/package-lock.json"
rm -rf "$tmp"
