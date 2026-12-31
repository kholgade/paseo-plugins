import type {
  PluginClientContext,
  PluginChatFooterItemProps,
} from "@getpaseo/plugin/client";
import { match, type Command } from "../shared/control";
type Navigation = NonNullable<PluginChatFooterItemProps["navigation"]>;
type Desktop = {
  voice(): {
    isVoiceMode: boolean;
    isMuted: boolean;
    activeServerId: string | null;
    activeAgentId: string | null;
  };
  workspace(): { workspaceId: string; serverId: string } | null;
  commands(): { id: string; title: string }[];
  run(id: string): boolean;
};
export function desktop(): Desktop | undefined {
  return Reflect.get(globalThis, "paseoVoiceDesktop");
}
export async function dispatch(
  c: PluginClientContext,
  nav: Navigation,
  cmd: Command,
  check: () => void,
) {
  const { action, target, value } = cmd;
  if (action === "commands" || action === "run") {
    const bridge = desktop();
    if (!bridge) throw Error("Paseo desktop bridge required");
    const actions = bridge.commands();
    if (action === "commands") return JSON.stringify(actions);
    check();
    const item = match(actions, target, (a) => [a.title]);
    return bridge.run(item.id)
      ? "Dispatched " + item.title
      : "Command unavailable";
  }
  const { entries: spaces } = await c.paseo.workspaces.list();
  const { entries } = await c.paseo.agents.list();
  const agents = entries.map((e) => e.agent);
  check();
  if (action === "list")
    return JSON.stringify({
      workspaces: spaces.map((w) => [
        w.id,
        w.projectDisplayName,
        w.title || w.name,
      ]),
      agents: agents.map((a) => [a.id, a.title, a.workspaceId, a.status]),
    });
  if (action === "createWorkspace") {
    if (!value?.startsWith("/")) throw Error("Provide an absolute folder path");
    const w = await c.paseo.workspaces.open(value);
    check();
    nav.openWorkspace({ workspaceId: w.id, focusHost: true });
    return "Requested workspace " + w.id;
  }
  if (["agent", "prompt", "cancel", "status"].includes(action)) {
    const agent = match(agents, target, (a) => [a.title || ""]);
    const handle = c.paseo.agents.ref(agent.id);
    if (action === "agent")
      nav.openAgent({ agentId: agent.id, focusHost: true });
    if (action === "prompt") {
      if (!value) throw Error("Missing prompt");
      await handle.send(value);
    }
    if (action === "cancel") await handle.cancel();
    return action === "status"
      ? agent.status
      : "Requested " + action + " for " + agent.title;
  }
  const w = match(spaces, cmd.workspace || target, (s) =>
    action === "project"
      ? [s.projectCustomName || "", s.projectDisplayName || ""]
      : [s.title || "", s.name, (s.projectDisplayName || "") + " / " + s.name],
  );
  const workspaceId = w.id;
  const open = () => nav.openWorkspace({ workspaceId, focusHost: true });
  if (action === "workspace" || action === "project") {
    open();
    return "Requested " + w.name + " " + w.id;
  }
  const handle = c.paseo.workspaces.ref(w);
  if (action === "terminal") {
    const t = await handle.terminals.create();
    check();
    c.workspaceLayout(workspaceId).open({
      panelId: "paseo/terminal",
      params: { terminalId: t.id },
    });
    return "Created terminal " + t.id;
  }
  if (action === "newAgent") {
    if (!value) throw Error("Specify provider/model");
    const a = await handle.agents.create({ config: { provider: value } });
    check();
    nav.openAgent({ agentId: a.id });
    return "Created " + a.id;
  }
  if (action === "browser") {
    if (!nav.openBrowser || !value || !/^https?:\/\//i.test(value))
      throw Error("Desktop and HTTP(S) URL required");
    nav.openBrowser({ workspaceId, url: value });
    return "Requested browser tab";
  }
  const layout = c.workspaceLayout(workspaceId);
  const state = layout.get();
  if (action === "tabs") return JSON.stringify(state);
  let tabId: string | undefined;
  if (action === "explorer") layout.explorer.toggle();
  else if (action === "closePane")
    layout.closePane(match(state.panes, target, () => []).id);
  else {
    const tab = match(state.tabs, target, (t) => [t.title]);
    tabId = tab.id;
    if (action === "split" && !tab.paneId)
      throw Error("Focus the tab before splitting");
    if (action === "focus") layout.focus(tab.id);
    if (action === "close") layout.close(tab.id);
    if (action === "split" && tab.paneId)
      layout.move(tab.id, { type: "split", paneId: tab.paneId, side: "right" });
  }
  open();
  const updated = layout.get();
  if (action === "focus" && updated.focusedTabId !== tabId)
    throw Error("Tab focus unverified");
  if (action === "close" && updated.tabs.some((t) => t.id === tabId))
    return "Close pending or cancelled";
  return JSON.stringify(updated);
}
