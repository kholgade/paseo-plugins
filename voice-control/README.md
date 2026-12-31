# Voice Control

Enable plugins and voice mode on Paseo 0.23.2. Run `bash install.sh` on the Mac hosting Paseo. Start a fresh interactive chat with plugin tool support, click **Pair voice control** in that chat, and activate voice there. Pairing persists across navigation until disconnect or plugin unload. On stock builds the paired agent can invoke the tool from typed input as well. Only pair a trusted agent. Disconnect when finished.

Ask the agent to use the desktop control tool and speak the outcome. Try “List my workspaces”, “Open server / main”, “List tabs in server / main”, “Focus the Logs tab in server / main” or “Create a workspace at /absolute/path”. Duplicate names require a unique ID or project-qualified name. Approval appears in the paired chat and expires after 11 seconds. Stop voice to interrupt the current invocation. A previously submitted operation may already have completed.

The plugin uses the native voice agent, microphone, interruption and playback. It exposes workspace and project selection, opening folders, tab and pane layout, Explorer, browser, terminal creation and agent creation, selection, prompts, cancellation and status. For a new agent provide provider/model. Navigation requests on stock Desktop report dispatch. The app can still show its own unsaved-work confirmation.

### Optional host bridge

The archive includes `paseo.patch` against the upstream getpaseo/paseo v0.23.2 source tree. From a source checkout run `git apply --check /absolute/path/paseo.patch`, then `git apply /absolute/path/paseo.patch` and build Desktop using that checkout's build instructions. The plugin installer leaves the signed app alone.

With this bridge, pairing checks the active voice agent, host and mute state before execution. Workspace navigation checks visible selection. Ask “List enabled commands”, then “Run [exact command ID]”. The bridge dispatches enabled actions in the current app context. Commands that require form data still open their interactive UI. The bridge requires a custom build and has only been checked for patch applicability. The stock build requires explicit workspace targets for tab actions.

Remove with `paseo plugin remove voice-control`.
