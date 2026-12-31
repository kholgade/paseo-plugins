# Paseo desktop plugins

Four independent release candidates for macOS and Paseo **0.23.2**. Each folder has its own installer. The other plugins and this repository’s development dependencies are optional.

| Plugin | Entry point | Additional requirements |
| --- | --- | --- |
| [Mermaid](mermaid/README.md) | Mermaid fences in chat | Chrome, Node 22+, npm |
| [Voice Control](voice-control/README.md) | Pair voice control in the chat footer | Voice mode, tool-capable agent. App command registry requires the included source patch. |
| [Turn Inspector](turn-inspector/README.md) | Inspect turns in the right sidebar | Owner account, local daemon, compatible provider environment |
| [Runboard](runboard/README.md) | Open Runboard in a workspace | Optional agent tool for automatic task updates |

### Install one

Install the Paseo CLI and enable plugins in the target daemon's settings. Extract one archive in its own directory. Review its source and run `bash install.sh` there. Alternatively run `bash mermaid/install.sh`, `bash voice-control/install.sh`, `bash turn-inspector/install.sh` or `bash runboard/install.sh` from a clone. Install on the Mac running the daemon. Each directory is trusted executable code. The installer copies it to `~/.paseo-kits/<id>`, installs it by directory and reloads it. Keep that directory in place.

Check `paseo plugin ls`. To uninstall, run `paseo plugin remove <id>`. Delete inspector data from the inspector before uninstalling. Removing a plugin retains its data.

### Development

Run `npm ci --legacy-peer-deps` with Node 24+ and `npm run check`. Run `npm test` on a Mac with Chrome. Run `bash package-plugins.sh` to create four independent archives and SHA-256 checksums under `dist/`. Verify archives with `shasum -a 256 -c SHA256SUMS` in that directory.

The HTTP tests use fixtures. The live probes in `tests/live.mjs` use your normal authentication and can consume provider quota. Run explicitly with `node tests/live.mjs claude codex`, `LOCAL_MODEL=your-model node tests/live.mjs local`, or `CLOUD_MODEL=your-model node tests/live.mjs cloud` with OLLAMA_API_KEY set. Only status and usage summaries are printed. A successful reply with zero captured calls indicates the harness bypassed the configured endpoint.

### Verification

Paseo loaded all four plugins on the same daemon. The Runboard read RPC returned the current workspace board. A real Mermaid RPC produced a PNG. A malformed fence returned an error for the UI fallback. A text-driven Claude session invoked the voice plugin's desktop tool with a simulated paired client. The optional Desktop patch passes git apply --check against the tagged source. Desktop microphone input, tab visibility and spoken feedback require manual verification on the target build.

### Release status

Preview. Desktop end-to-end testing, full command coverage, and live trace parity across providers remain release gates. See each plugin's README for observed limitations. No trace data belongs in Git.
