# Mermaid

Render Mermaid diagrams inline in chat with zoom, dark mode and a source fallback for invalid diagrams.

[![License MIT](https://img.shields.io/badge/license-MIT-16865c)](LICENSE) · [Paseo Plugins](https://github.com/kholgade/paseo-plugins)

## Security and access

Requires macOS, Node 22+, npm and Chrome in Applications. The build installs locked dependencies with lifecycle scripts disabled and prepares a local Node helper. Diagram text goes to a Chrome subprocess over stdin. Rendering blocks page network requests. The helper lives in ~/.paseo-kits/mermaid.

## Getting started


For Paseo 0.23.2 on macOS with Node 22+, npm and Google Chrome installed in /Applications. Enable plugins on the local daemon, then run `bash install.sh` from this directory. The installer installs locked dependencies and smoke-tests Chrome. Reinstall after moving the Node executable.

Paste this into a chat as Markdown.

```mermaid
flowchart LR
  Prompt --> Agent --> Result
```

The plugin waits for a completed code fence. Use Source, Diagram, + and − to inspect a diagram. Invalid input falls back to source. The host launches a separate offline Chrome process per render. Input is passed over stdin. The helper uses strict Mermaid security and disables page network requests. Directives, front matter and click statements are excluded. Oversized diagrams fall back to source.

Run `paseo plugin reload mermaid` after edits or `paseo plugin remove mermaid` to uninstall.
