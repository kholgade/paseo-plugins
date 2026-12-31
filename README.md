# Paseo Plugins

[![License MIT](https://img.shields.io/badge/license-MIT-16865c)](LICENSE)
[![Paseo 0.23.2](https://img.shields.io/badge/Paseo-0.23.2-496adc)](https://paseo.sh)
![Platform macOS](https://img.shields.io/badge/platform-macOS-333333)

Render diagrams in chat, follow live agent sessions across projects, and inspect the messages and tools behind each turn.

Three independent release candidates for macOS and Paseo **0.23.2**. Each folder has its own installer. The other plugins and this repository’s development dependencies are optional.

| Plugin | Entry point | Additional requirements |
| --- | --- | --- |
| [Mermaid](mermaid/README.md) | Mermaid fences in chat | Chrome, Node 22+, npm |
| [Turn Inspector](turn-inspector/README.md) | Inspect turns in the right sidebar | Owner account, local daemon, compatible provider environment |
| [Runboard](runboard/README.md) | Open Runboard in a workspace | Optional agent tool for automatic task updates |

## Quick start

Clone the repository and run the installer for the plugin you want.

```bash
git clone https://github.com/kholgade/paseo-plugins.git
cd paseo-plugins
bash runboard/install.sh
paseo plugin ls
```

For Mermaid or Turn Inspector, substitute the directory name in the install command.

## Try the tools

- **Runboard** — Open **+ → Runboard** in Explorer. Ask a fresh agent to use `runboard_update` for each step and include deliverables when finished.
- **Turn Inspector** — Open **+ → Inspect turns**, choose a chat and expand a turn. Automatic capture may store prompts and file contents. Use **Capture → Off** for sensitive work.
- **Mermaid** — Ask for a flowchart in a fenced `mermaid` block. Switch between source and diagram in chat.

## Installation details

Install the Paseo CLI and enable plugins in the target daemon's settings. Extract one archive in its own directory. Review its source and run `bash install.sh` there. Alternatively run `bash mermaid/install.sh`, `bash turn-inspector/install.sh` or `bash runboard/install.sh` from a clone. Install on the Mac running the daemon. Each directory is trusted executable code. The installer copies it to `~/.paseo-kits/<id>`, installs it by directory and reloads it. Keep that directory in place.

Check `paseo plugin ls`. To uninstall, run `paseo plugin remove <id>`. Delete inspector data from the inspector before uninstalling. Removing a plugin retains its data.

### Development

Run `npm ci --legacy-peer-deps` with Node 24+ and `npm run check`. Run `npm test` on a Mac with Chrome. Run `bash package-plugins.sh` to create three independent archives and SHA-256 checksums under `dist/`. Verify archives with `shasum -a 256 -c SHA256SUMS` in that directory.

The HTTP tests use fixtures. The live probes in `tests/live.mjs` use your normal authentication and can consume provider quota. Run explicitly with `node tests/live.mjs claude codex`, `LOCAL_MODEL=your-model node tests/live.mjs local`, or `CLOUD_MODEL=your-model node tests/live.mjs cloud` with OLLAMA_API_KEY set. Only status and usage summaries are printed. A successful reply with zero captured calls indicates the harness bypassed the configured endpoint.

### Verification

Paseo loaded all three plugins on the same daemon. The Runboard read RPC returned the current workspace board. A real Mermaid RPC produced a PNG. A malformed fence returned an error for the UI fallback.

### Release status

Preview. Desktop end-to-end testing, full command coverage, and live trace parity across providers remain release gates. See each plugin's README for observed limitations. No trace data belongs in Git.

## License and security

Published under the [MIT License](LICENSE). Read the [security policy](SECURITY.md) before installing. Report vulnerabilities privately through [GitHub](https://github.com/kholgade/paseo-plugins/security/advisories/new).
