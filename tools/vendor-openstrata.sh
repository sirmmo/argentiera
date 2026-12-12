#!/bin/sh
# Copies the OpenStrata engine (https://github.com/sirmmo/openstrata) into vendor/openstrata/: its
# modules (src/), its licence; and notes the version and commit in vendor/openstrata/VERSION.
#   sh tools/vendor-openstrata.sh [path to an openstrata checkout]   (default: ../openstrata, or $OPENSTRATA)
# Argentiera changes nothing in vendor/: change the engine there, and copy it again.
# (Copied from ArchaeoDig's tools/vendor-openstrata.sh.)
set -e
cd "$(dirname "$0")/.."
src=${1:-${OPENSTRATA:-../openstrata}}
[ -f "$src/src/mining.js" ] || { echo "no OpenStrata checkout with the mine engine at $src" >&2; exit 1; }
dst=vendor/openstrata
rm -rf "$dst"
mkdir -p "$dst"
cp -r "$src/src" "$dst/"
cp "$src/LICENSE" "$src/package.json" "$dst/"
version=$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' "$src/package.json")
commit=$(git -C "$src" rev-parse --short=12 HEAD 2>/dev/null || echo unknown)
dirty=$(git -C "$src" status --porcelain --untracked-files=no 2>/dev/null | grep -q . && echo " (with uncommitted changes)" || true)
printf 'openstrata %s\ncommit %s%s\ncopied %s by tools/vendor-openstrata.sh\n' "$version" "$commit" "$dirty" "$(date -u +%Y-%m-%d)" > "$dst/VERSION"
cat "$dst/VERSION"
