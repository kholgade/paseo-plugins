#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
for plugin in mermaid voice-control turn-inspector runboard; do
  files=(install.sh README.md package.json paseo-plugin.json index.server.ts index.client.tsx shared)
  case "$plugin" in
    mermaid) files+=(render.mjs package-lock.json) ;;
    voice-control) files+=(paseo.patch client) ;;
    turn-inspector|runboard) files+=(server) ;;
  esac
  COPYFILE_DISABLE=1 tar -czf "dist/$plugin.tar.gz" -C "$plugin" "${files[@]}"
done
(cd dist && shasum -a 256 *.tar.gz > SHA256SUMS)
