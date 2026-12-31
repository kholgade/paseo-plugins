#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
command -v paseo >/dev/null || { echo "Install Paseo CLI first"; exit 1; }
version=$(paseo --version)
[[ "$version" == "0.23.2" ]] || { echo "This build targets Paseo 0.23.2 (found $version)"; exit 1; }
name=mermaid
target="$HOME/.paseo-kits/$name"
configured=$(paseo plugin ls "$name" --json "$@" 2>/dev/null || true)
if [[ "$configured" == *'"id": "'$name'"'* ]] && ! grep -Fq '"path": "'"$target"'"' <<<"$configured"; then
  echo "A different installation already uses $name. Remove it first with paseo plugin remove $name."
  exit 1
fi
umask 077
mkdir -p "$target"
if [[ "$PWD" != "$target" ]]; then
  cp -R index.client.tsx index.server.ts shared paseo-plugin.json package.json README.md "$target/"
fi
test -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" || { echo "Install Google Chrome in Applications"; exit 1; }
node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)'
if [[ "$PWD" != "$target" ]]; then cp prepare-renderer.sh package-lock.json render.mjs "$target/"; fi
npm ci --prefix "$target" --omit=dev --ignore-scripts --no-audit --no-fund
ln -sfn "$(command -v node)" "$target/node"
echo '{"code":"graph LR; Install-->Ready","dark":false}' | "$target/node" "$target/render.mjs" >/dev/null
if [[ "$configured" != *'"id": "'$name'"'* ]]; then
  paseo plugin install "$target" "$@"
fi
paseo plugin reload "$name" "$@"
