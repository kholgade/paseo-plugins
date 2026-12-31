#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
target="$HOME/.paseo-kits/mermaid"
mkdir -p "$target"
if [[ "$PWD" == "$target" ]]; then exit 0; fi
test -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)'
cp package.json package-lock.json render.mjs "$target/"
npm ci --prefix "$target" --omit=dev --ignore-scripts --no-audit --no-fund
ln -sfn "$(command -v node)" "$target/node"
