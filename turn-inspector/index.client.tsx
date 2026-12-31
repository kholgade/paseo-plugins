import type {
  PluginClientContext,
  PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { useAgents, useAgent } from "@getpaseo/plugin/client";
import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { inspect } from "./shared/inspect";
export default function contribute(c: PluginClientContext) {
  function Screen({
    agent,
    theme,
  }: Pick<PluginWorkspacePanelProps, "theme"> & { agent: string }) {
    const [page, setPage] = useState(0);
    const [info, setInfo] = useState({
      enabled: "off",
      report: "Loading…",
      more: false,
    });
    const [confirm, setConfirm] = useState("");

    const color = theme.colors.foreground;
    async function load(
      action:
        | "read"
        | "delete"
        | "off"
        | "claude"
        | "codex"
        | "local"
        | "cloud" = "read",
    ) {
      try {
        setInfo(await c.rpc(inspect, { agent, action, page }));
      } catch (e) {
        setInfo({ enabled: "unknown", report: String(e), more: false });
      }
    }
    useEffect(() => {
      void load();
    }, [agent, page]);
    function button(label: string, run: () => void) {
      return (
        <Pressable key={label} onPress={run}>
          <Text style={{ color: theme.colors.accent, padding: 6 }}>
            {label}
          </Text>
        </Pressable>
      );
    }
    return (
      <View style={{ flex: 1, padding: 14 }}>
        <Text style={{ color }}>
          Capture · {info.enabled} · Reopen the agent after changing routes.
          Traces can contain sensitive prompts and files.
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {(
            ["claude", "codex", "local", "cloud", "off", "delete"] as const
          ).map((a) =>
            button(confirm === a ? "Confirm " + a : a, () => {
              if (confirm !== a) {
                setConfirm(a);
                return;
              }
              setConfirm("");
              void load(a);
            }),
          )}
          {button("Refresh", () => {
            setConfirm("");
            void load();
          })}
          {page > 0 && button("Previous", () => setPage(page - 1))}
          {info.more && button("Next", () => setPage(page + 1))}
        </View>
        <ScrollView key={agent + page}>
          <Text selectable style={{ color, fontFamily: "Menlo", fontSize: 12 }}>
            {info.report || "No recorded turns"}
          </Text>
        </ScrollView>
      </View>
    );
  }
  function Workspace({ workspaceId, theme }: PluginWorkspacePanelProps) {
    const agents = useAgents({
      where: (a) => a.workspaceId === workspaceId && !a.background,
      orderBy: ["lastActivityAt", "desc"],
    });
    const [choice, select] = useState("");
    const current = agents.find((a) => a.id === choice) ?? agents[0];
    useEffect(() => {
      select("");
    }, [workspaceId]);
    function row(ref: (typeof agents)[number]) {
      return (
        <Chat
          key={ref.id}
          id={ref.id}
          selected={current?.id === ref.id}
          choose={() => select(ref.id)}
          theme={theme}
        />
      );
    }
    return (
      <View style={{ flex: 1 }}>
        <ScrollView horizontal style={{ flexGrow: 0, maxHeight: 52 }}>
          {agents.map(row)}
        </ScrollView>
        {current ? (
          <Screen key={current.id} agent={current.id} theme={theme} />
        ) : (
          <Text style={{ color: theme.colors.foreground, padding: 16 }}>
            Open a chat in this workspace to inspect turns.
          </Text>
        )}
      </View>
    );
  }
  function Chat({
    id,
    selected,
    choose,
    theme,
  }: {
    id: string;
    selected: boolean;
    choose: () => void;
    theme: PluginWorkspacePanelProps["theme"];
  }) {
    const title = useAgent(id, (a) => a.title);
    return (
      <Pressable
        onPress={choose}
        style={{
          padding: 10,
          backgroundColor: selected
            ? theme.colors.surface2
            : theme.colors.surface0,
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            maxWidth: 220,
            color: selected ? theme.colors.accent : theme.colors.foreground,
          }}
        >
          {title || "Chat"} · {id.slice(0, 6)}
        </Text>
      </Pressable>
    );
  }
  const panel = c.addWorkspacePanel({
    id: "inspect",
    title: "Inspect turns",
    icon: "ChartColumn",
    locations: ["explorer"],
    Component: Workspace,
  });
  const command = c.addCommandCenterItem({
    id: "show",
    title: "Inspect turns",
    icon: "ChartColumn",
    context: "workspace",
    onSelect({ openPanel }) {
      openPanel("inspect", { location: "explorer" });
    },
  });
  return () => {
    command();
    panel();
  };
}
