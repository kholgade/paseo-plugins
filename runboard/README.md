# Runboard

Follow open agent sessions across workspaces, track task progress and blockers, and reply to agent questions from Explorer.

[![License MIT](https://img.shields.io/badge/license-MIT-16865c)](LICENSE) · [Paseo Plugins](https://github.com/kholgade/paseo-plugins)

## Security and access

Reads session titles, activity and workspace metadata. Stores task details and recent activity on the daemon. The runboard_update tool writes progress for its own workspace. Send answer sends your reply to the reporting agent and can trigger a billable turn.

## Getting started


An independent, workspace-scoped progress panel inspired by [the Progress plugin](https://github.com/stevecastaneda/paseo-plugins/tree/main/progress). It uses Paseo’s native agent tools and workspace identity. It keeps data outside your worktree and requires no shell launcher.

On macOS with the Paseo 0.23.2 CLI and plugins enabled, run `bash install.sh`. Open a workspace, select **Runboard** from the right sidebar + menu or search **Open Runboard** in the command center. Use Add to plan work manually, then Start or Mark done. Clear completed tasks from the Done view. Select Show handoff for a copyable progress summary.

In a fresh tool-capable agent session, try this prompt.

> Use runboard_update for each task. Plan three tasks first. Keep the titles stable. Update progress as you work, include file paths as deliverables, and use question with a note if you need my input. Verify before marking tasks done.

The tool accepts title, status, progress, optional note and optional deliverable. Use planned, working, blocked, question or done. A question or blocker requires a note. Repeating the same title for the same agent updates its existing task. Progress is the average across current tasks. Done counts as 100%. Quiet marks an inactive task after 15 minutes. The panel refreshes every three seconds and the footer checks attention every eight seconds. Only tasks explicitly added or reported appear.

Send answer posts to the originating chat. It can start another model turn. Open agent jumps there directly. Task descriptions, questions, replies and paths can be sensitive. Data stays on the daemon in Runboard's private plugin directory. Limit 150 tasks and 25 recent events per workspace.

Uninstall with `paseo plugin remove runboard`. Paseo retains plugin data across reinstalls.

Sessions shows all open conversations across workspaces on this host, including working helpers. Active only filters to running, starting, background work, and attention requests. Click a session to open it. The task board below stays scoped to the current workspace.
