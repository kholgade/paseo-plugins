import type { PluginServerContext } from "@getpaseo/plugin/server";
import { defineAgentTool } from "@getpaseo/plugin/server";
import { change, inspect, report } from "./shared/board";
import { createStore } from "./server/store";
export default function contribute(server: PluginServerContext) {
  const store = createStore(server.dataDir);
  const busy = new Set<string>();
  const active = new Set<string>();
  server.handle(inspect, ({ workspace }) => {
    const state = store.read(workspace);
    for (const t of state.tasks)
      t.running = !!t.agentId && active.has(t.agentId);
    return state;
  });
  server.handle(
    change,
    async ({ workspace, action, text, id, revision }, { paseo }) => {
      const state = store.read(workspace);
      if (action === "clearDone") {
        state.tasks = state.tasks.filter((t) => t.status !== "done");
        return store.save(workspace, state, "Completed tasks cleared");
      }
      if (action === "add") {
        if (!text?.trim() || text.length > 120)
          throw Error("Enter a task of 1–120 characters");
        if (
          state.tasks.some(
            (t) =>
              !t.agentId && t.title.toLowerCase() === text.trim().toLowerCase(),
          )
        )
          throw Error("Task already exists");
        return store.update(
          workspace,
          { title: text.trim(), status: "planned", progress: 0 },
          "You",
        );
      }
      const item = state.tasks.find((t) => t.id === id);
      if (!item || item.revision !== revision || busy.has(item.id))
        throw Error("Task changed. Refresh and retry.");
      if (action === "remove")
        state.tasks = state.tasks.filter((t) => t !== item);
      if (action === "answer") {
        if (!item.agentId || !text?.trim() || item.status !== "question")
          throw Error("Provide a reply for an open question");
        const handle = paseo.agents.ref(item.agentId);
        busy.add(item.id);
        try {
          await handle.refresh();
          if (handle.workspaceId !== workspace)
            throw Error("Agent has moved to another workspace");
          if (
            store.read(workspace).tasks.find((t) => t.id === id)?.revision !==
            revision
          )
            throw Error("Question has changed");
          await handle.send("Answer for " + item.title + ": " + text);
          const fresh = store.read(workspace);
          const current = fresh.tasks.find((t) => t.id === id);
          if (!current || current.revision !== revision) return fresh;
          current.note = "Answer sent · " + text.slice(0, 1000);
          current.status = "working";
          current.updated = Date.now();
          current.revision++;
          return store.save(workspace, fresh, "Answer sent · " + item.title);
        } finally {
          busy.delete(item.id);
        }
      }
      if (action === "finish") {
        item.status = "done";
        item.progress = 100;
      }
      if (action === "start" || action === "reopen") {
        item.status = "working";
        item.progress = action === "reopen" ? 0 : Math.max(1, item.progress);
      }
      item.updated = Date.now();
      item.revision++;
      return store.save(workspace, state, action + " · " + item.title);
    },
  );
  const tool = defineAgentTool({
    name: "runboard_update",
    description:
      "Track a multi-step job in this workspace. Use one stable title per task. Set status planned, working, blocked, question or done and progress 0 to 100. Include note for a question or blocker, deliverable for a file or link. Mark done only after verification.",
    input: report,
    async execute(input, { agent, signal }) {
      if (signal.aborted) throw Error("Update cancelled");
      if (!agent.workspaceId) throw Error("Open a workspace to use Runboard");
      const state = store.update(
        agent.workspaceId,
        {
          ...input,
          agentId: agent.id,
          owner: agent.title || agent.provider,
          running: active.has(agent.id),
        },
        "Agent",
      );
      return {
        text:
          "Recorded " +
          state.tasks[0].title +
          " at " +
          state.tasks[0].progress +
          "%",
      };
    },
  });
  server.addHook("agent.open.before", async ({ request }) => {
    if (request.purpose !== "interactive" || !request.capabilities.tools)
      return;
    return { ...request, tools: [...request.tools, tool] };
  });
  function presence(
    agent: { id: string; workspaceId: string | null },
    running: boolean,
  ) {
    if (running) active.add(agent.id);
    else active.delete(agent.id);
    if (!agent.workspaceId) return;
    const state = store.read(agent.workspaceId);
    const rows = state.tasks.filter(
      (t) => t.agentId === agent.id && t.status !== "done",
    );
    if (!rows.length) return;
    for (const t of rows) t.running = running;
    store.save(
      agent.workspaceId,
      state,
      (running ? "Agent started · " : "Agent paused · ") + rows[0].owner,
    );
  }
  server.addHook("agent.turn.before", async ({ agent }) =>
    presence(agent, true),
  );
  server.addHook("agent.turn.after", async ({ agent }) =>
    presence(agent, false),
  );
  server.addHook("agent.close.after", async ({ agent }) => {
    if (active.has(agent.id)) presence(agent, false);
  });
  return () => active.clear();
}
