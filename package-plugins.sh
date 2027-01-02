#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
for plugin in mermaid turn-inspector runboard; do
  files=(LICENSE OVERVIEW.md install.sh README.md package.json paseo-plugin.json index.server.ts index.client.tsx shared assets)
  case "$plugin" in
    mermaid) files+=(prepare-renderer.sh render.mjs package-lock.json) ;;
    turn-inspector|runboard) files+=(server) ;;
  esac
  COPYFILE_DISABLE=1 tar -czf "dist/$plugin.tar.gz" -C "$plugin" "${files[@]}"
done
(cd dist && shasum -a 256 mermaid.tar.gz turn-inspector.tar.gz runboard.tar.gz > SHA256SUMS)
