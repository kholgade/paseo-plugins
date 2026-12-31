import type {
  PluginClientContext,
  PluginScreenProps,
} from "@getpaseo/plugin/client";
import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { inspect } from "./shared/inspect";
export default function contribute(c: PluginClientContext) {
  function Screen({ params, theme }: PluginScreenProps) {
    const [page, setPage] = useState(0);
    const [info, setInfo] = useState({
      enabled: "off",
      report: "Loading…",
      more: false,
    });
    const [confirm, setConfirm] = useState("");
    const agent = String(params.agent);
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
  const screen = c.addScreen({
    id: "inspect",
    title: "Turn inspector",
    Component: Screen,
  });
  const footer = c.addChatFooterItem({
    id: "open",
    Component: ({ agentId, openScreen, theme }) => (
      <Pressable
        onPress={() =>
          openScreen({ screenId: "inspect", params: { agent: agentId } })
        }
      >
        <Text style={{ color: theme.colors.foreground, padding: 6 }}>
          Inspect turns
        </Text>
      </Pressable>
    ),
  });
  return () => {
    screen();
    footer();
  };
}
