#!/bin/sh
# Assembles a build of Argentiera into a folder (for the site, Wavedash and itch.io alike):
#   sh tools/assemble.sh <folder>
# the page, its code, the engine's modules, the game folder, the block textures, the codex's
# woodcuts, the fantasy models, the fonts and icons, and the achievements (their list and the
# openachievements library). The service worker is not copied: the site adds it (Pages workflow);
# the platforms do without. (After ArchaeoDig's.)
set -e
cd "$(dirname "$0")/.."
out=${1:?usage: sh tools/assemble.sh <folder>}
mkdir -p "$out/vendor/openstrata" "$out/vendor/openachievements" "$out/vendor/three" "$out/vendor/jsm"
cp -r index.html style.css manifest.webmanifest achievements.json icons js game textures codex models fonts "$out/"
cp DATA.md LICENSE "$out/" 2>/dev/null || true
rm -f "$out/js/bot.js"
cp -r vendor/openstrata/src vendor/openstrata/LICENSE vendor/openstrata/VERSION "$out/vendor/openstrata/"
rm -f "$out/vendor/openstrata/src/node.js"
cp vendor/three/three.module.min.js vendor/three/LICENSE vendor/three/VERSION "$out/vendor/three/"
cp -r vendor/jsm/loaders vendor/jsm/utils vendor/jsm/LICENSE "$out/vendor/jsm/"
cp vendor/openachievements/openachievements.js vendor/openachievements/openachievements.wasm vendor/openachievements/LICENSE-MIT.txt vendor/openachievements/VERSION "$out/vendor/openachievements/"
rm -f "$out/icons/README.md"
