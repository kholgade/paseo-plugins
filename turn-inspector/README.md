# Turn Inspector

Browse a searchable timeline of prompts, replies, tool results and token usage with expandable details and a separate raw JSON tab.

[![License MIT](https://img.shields.io/badge/license-MIT-16865c)](LICENSE) · [Paseo Plugins](https://github.com/kholgade/paseo-plugins)

## Security and access

Automatic capture is enabled for compatible interactive sessions. A loopback relay forwards requests and authentication headers to the configured provider. Local traces can contain secrets in prompts, responses and tool output. Choose Off to disable or Delete to erase traces. Subscription Codex may bypass capture.

## Getting started


Enable plugins on Paseo 0.23.2 and run `bash install.sh` on the daemon Mac. As the local owner, open **Inspect turns** from the right sidebar + menu and select a chat from the tabs at the top. Read recent timeline items, prompts, tool calls, results and replies. Refresh to fetch new events. Pages split long reports into text sections.

Capture defaults to Auto for supported agents. Existing Off settings persist. Open Capture to change routes or disable recording. Reopen the provider session to apply the environment hook. Keep the daemon running while the session uses a relay. After disable or removal, reopen the provider before sending more prompts. Delete disables collection and removes that agent's local trace. Paseo retains its own timeline.

| Route | Expected transport |
| --- | --- |
| claude | Claude Code using ANTHROPIC_BASE_URL and Anthropic Messages |
| codex | Codex using OPENAI_BASE_URL and HTTP Responses with OpenAI API authentication |
| local | Ollama provider using OLLAMA_HOST with localhost:11434, including locally routed cloud models |
| cloud | Ollama provider using OLLAMA_HOST with https://ollama.com and its own cloud authentication |

A loopback listener with a random per-session path forwards allowed paths to the fixed upstream. Provider profiles must honor the indicated environment variable. Custom base URLs, in-process clients, WebSockets and ChatGPT-authenticated Codex sessions can bypass this route. Subscription Codex returned a reply with zero captured HTTP calls in testing. If a model fails to respond after changing a route, select off and restart the agent.

The report associates each request with the agent's active turn at request start. It includes observed call counts, retries as separate requests, provider request IDs when present, messages, transmitted instructions, responses, cache usage and reported token counts. No provider-side private data is inferred. Calls outside active turns are unmatched. The latest 100 projected timeline entries can be partial. Correlation is timing-based and can be uncertain under concurrent background calls.

The owner RPC accepts direct and local IPC clients. Traces are private files in Paseo's plugin data directory. Each agent stops accumulating traces near 32 MiB. Requests and responses share an 8 MiB limit per call. Authentication headers are excluded. Common secret fields and token patterns are masked, but text, file contents and tool results can contain other secrets. Use only with material suitable for local storage. Delete traces before uninstalling with `paseo plugin remove turn-inspector`.

### Session usage

When capture is enabled, the end-of-turn hook saves the latest provider usage snapshot if the timeline tail still matches the completed turn and the agent is idle. The snapshot can be cumulative. The inspector shows it separately from HTTP token totals to avoid double counting. A missing snapshot or zero model calls means coverage is uncertain.

A live Paseo probe captured Claude Messages with usage. A ChatGPT-authenticated Codex probe produced session usage but zero HTTP requests. The local Ollama relay returned a local embedding and a cloud-model chat with counts. Direct cloud capture and local text generation need live verification.

The sidebar opens the newest turn as a tree. Click a field to expand or collapse it. Use Older turn and Newer turn to browse. Open raw JSON launches the selected turn in a separate main-area tab. Raw uses the same redacted data as the tree.
