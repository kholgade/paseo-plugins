#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
command -v paseo >/dev/null || { echo "Install Paseo CLI first"; exit 1; }
version=$(paseo --version)
[[ "$version" == "0.23.2" ]] || { echo "This build targets Paseo 0.23.2 (found $version)"; exit 1; }
name=voice-control
target="$HOME/.paseo-kits/$name"
configured=$(paseo plugin ls "$name" --json "$@" 2>/dev/null || true)
if [[ "$configured" == *'"id": "'$name'"'* ]] && ! grep -Fq '"path": "'"$target"'"' <<<"$configured"; then
  echo "A different installation already uses $name. Remove it first with paseo plugin remove $name."
  exit 1
fi
umask 077
mkdir -p "$target"
if [[ "$PWD" != "$target" ]]; then
  cp -R index.client.tsx index.server.ts client shared paseo-plugin.json package.json README.md "$target/"
fi
if [[ "$PWD" != "$target" ]]; then cp paseo.patch "$target/"; fi
if [[ "$configured" != *'"id": "'$name'"'* ]]; then
  paseo plugin install "$target" "$@"
fi
paseo plugin reload "$name" "$@"
