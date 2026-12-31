Render Mermaid diagrams inline in chat with zoom, dark mode and a source fallback for invalid diagrams.

Requires macOS, Node 22+, npm and Chrome in Applications. The build installs locked dependencies with lifecycle scripts disabled and prepares a local Node helper. Diagram text goes to a Chrome subprocess over stdin. Rendering blocks page network requests. The helper lives in ~/.paseo-kits/mermaid.

Paste this into a chat as Markdown.
