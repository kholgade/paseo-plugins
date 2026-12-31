# Mermaid

For Paseo 0.23.2 on macOS with Node 22+, npm and Google Chrome installed in /Applications. Enable plugins on the local daemon, then run `bash install.sh` from this directory. The installer installs locked dependencies and smoke-tests Chrome. Reinstall after moving the Node executable.

Paste this into a chat as Markdown.

```mermaid
flowchart LR
  Prompt --> Agent --> Result
```

The plugin waits for a completed code fence. Use Source, Diagram, + and − to inspect a diagram. Invalid input falls back to source. The host launches a separate offline Chrome process per render. Input is passed over stdin. The helper uses strict Mermaid security and disables page network requests. Directives, front matter and click statements are excluded. Oversized diagrams fall back to source.

Run `paseo plugin reload mermaid` after edits or `paseo plugin remove mermaid` to uninstall.
