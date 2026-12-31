import type {
  PluginClientContext,
  PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { useAgents, useAgent } from "@getpaseo/plugin/client";
import { z } from "zod";
import { useEffect, useState, useRef } from "react";
import { TextInput, View, Text, Pressable, ScrollView } from "react-native";
import { inspect } from "./shared/inspect";
type Theme = PluginWorkspacePanelProps["theme"];
function Tree({
  name,
  value,
  theme,
  depth = 0,
}: {
  name: string;
  value: unknown;
  theme: Theme;
  depth?: number;
}) {
  const [expanded, toggle] = useState(depth === 0);
  const [limit, show] = useState(40);
  const colors = theme.colors;
  const object = value !== null && typeof value === "object";
  const keys = object ? Object.keys(value) : [];
  const label = Array.isArray(value)
    ? keys.length + " items"
    : keys.length + " fields";
  const long = typeof value === "string" && value.length > 100;
  const expandable = keys.length > 0 || long;
  const text = String(value);
  return (
    <View
      style={{
        paddingLeft: depth ? 9 : 0,
        borderLeftWidth: depth ? 1 : 0,
        borderColor: colors.border,
      }}
    >
      <Pressable
        disabled={!expandable}
        onPress={() => toggle(!expanded)}
        style={{ paddingVertical: 5 }}
      >
        <Text
          selectable={!expandable}
          style={{ color: colors.foreground, fontSize: 13, lineHeight: 19 }}
        >
          <Text style={{ color: colors.accent }}>
            {expandable ? (expanded ? "▾  " : "▸  ") : ""}
          </Text>
          <Text style={{ fontWeight: "600" }}>{name}</Text>
          <Text style={{ color: colors.foregroundMuted }}>
            {object ? "  ·  " + label : "   "}
          </Text>
          {object
            ? ""
            : long
              ? expanded
                ? ""
                : text.slice(0, 100) + "…"
              : text}
        </Text>
      </Pressable>
      {expanded && long && (
        <Text selectable style={{ color: colors.foreground, lineHeight: 19 }}>
          {text}
        </Text>
      )}
      {expanded &&
        keys
          .slice(0, limit)
          .map((k) => (
            <Tree
              key={k}
              name={k}
              value={(value as Record<string, unknown>)[k]}
              theme={theme}
              depth={depth + 1}
            />
          ))}
      {expanded && keys.length > limit && (
        <Pressable onPress={() => show(limit + 40)}>
          <Text style={{ color: colors.accent, padding: 8 }}>Show more</Text>
        </Pressable>
      )}
    </View>
  );
}
export default function contribute(c: PluginClientContext) {
  async function read(
    agent: string,
    action: "auto" | "read" | "delete" | "off" | "claude" | "codex" | "local" | "cloud",
    turn?: string,
  ) {
    const first = await c.rpc(inspect, { agent, action, page: 0, turn });
    let raw = first.report,
      more = first.more;
    const id = turn ?? first.turns[0];
    for (let page = 1; more; page++) {
      const next = await c.rpc(inspect, {
        agent,
        action: "read",
        page,
        turn: id,
      });
      raw += next.report;
      more = next.more;
    }
    return {
      enabled: first.enabled,
      observed: first.observed,
      turns: first.turns,
      previews: first.previews,
      id,
      record: raw ? JSON.parse(raw) : null,
    };
  }
  function Raw({
    agent,
    turn,
    theme,
  }: {
    agent: string;
    turn: string;
    theme: Theme;
  }) {
    const [body, setBody] = useState("Loading…");
    useEffect(() => {
      let live = true;
      read(agent, "read", turn).then(
        (r) => {
          if (live)
            setBody(
              r.record
                ? JSON.stringify(r.record, null, 2)
                : "Turn no longer available",
            );
        },
        (e) => {
          if (live) setBody(String(e));
        },
      );
      return () => {
        live = false;
      };
    }, [agent, turn]);
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text
          selectable
          style={{
            fontFamily: "Menlo",
            fontSize: 12,
            color: theme.colors.foreground,
          }}
        >
          {body}
        </Text>
      </ScrollView>
    );
  }
  function Screen({
    agent,
    workspaceId,
    theme,
  }: Pick<PluginWorkspacePanelProps, "theme"> & {
    agent: string;
    workspaceId: string;
  }) {
    const [info, setInfo] = useState<Awaited<ReturnType<typeof read>>>({
      enabled: "off",
      observed: 0,
      turns: [],
      previews: [],
      id: "",
      record: null,
    });
    const [error, setError] = useState("");
    const [settings, configure] = useState(false);
    const provider = useAgent(agent, (a) => a.provider) || "Unknown";
    const model = useAgent(agent, (a) => a.model);
    const [pending, reopen] = useState(false);
    const serial = useRef(0);
    const [expanded, expand] = useState("");
    const [query, search] = useState("");

    const [confirm, setConfirm] = useState("");

    const color = theme.colors.foreground;
    async function load(
      action:
        | "auto"
        | "read"
        | "delete"
        | "off"
        | "claude"
        | "codex"
        | "local"
        | "cloud" = "read",
      turn?: string,
    ) {
      const ticket = ++serial.current;
      try {
        const data = await read(agent, action, turn);
        if (ticket === serial.current) {
          setInfo(data);
          setError("");
        }
      } catch (e) {
        if (ticket === serial.current) setError(String(e));
      }
    }
    useEffect(() => {
      void load();
      return () => {
        serial.current++;
      };
    }, [agent]);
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
        <Text style={{ color, fontWeight: "600" }}>
          {provider} · {model || "Default model"}
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          {button(
            "Capture · " + info.enabled + (settings ? " ▴" : " ▾"),
            () => {
              configure(!settings);
              setConfirm("");
            },
          )}
          {button("↻ Refresh", () => void load("read", expanded || undefined))}
        </View>
        <Text style={{ color: theme.colors.foregroundMuted, paddingBottom: 8 }}>
          {pending
            ? "Reopen the agent to apply the new route."
            : info.enabled === "off"
              ? "Capture off"
              : info.observed
                ? info.observed + " captured calls"
                : "Waiting for first captured call · Session usage may still be available"}
        </Text>
        {settings && (
          <View
            style={{
              padding: 9,
              backgroundColor: theme.colors.surface1,
              borderRadius: 8,
              marginBottom: 8,
            }}
          >
            <Text style={{ color }}>
              Traces can include private prompts and file contents. Delete
              disables capture and erases {info.observed} calls.
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {(
                [
                  "auto",
                  "claude",
                  "codex",
                  "local",
                  "cloud",
                  "off",
                  "delete",
                ] as const
              )
                .filter(
                  (a) =>
                    ["auto", "off", "delete"].includes(a) ||
                    provider
                      .toLowerCase()
                      .includes(a === "local" || a === "cloud" ? "ollama" : a),
                )
                .map((a) =>
                  button(
                    confirm === a
                      ? "Confirm " + a
                      : info.enabled === a
                        ? "✓ " + a
                        : a,
                    () => {
                      if (a === "delete" && confirm !== a) {
                        setConfirm(a);
                        return;
                      }
                      setConfirm("");
                      reopen(true);
                      void load(a, expanded || undefined);
                    },
                  ),
                )}
            </View>
          </View>
        )}
        {error && (
          <Text selectable style={{ color }}>
            {error}
          </Text>
        )}
        <TextInput
          placeholder="Search prompts and replies"
          placeholderTextColor={theme.colors.foregroundMuted}
          value={query}
          onChangeText={search}
          style={{
            color,
            padding: 9,
            borderWidth: 1,
            borderColor: theme.colors.border,
            borderRadius: 7,
          }}
        />
        <ScrollView key={agent}>
          {!info.turns.length && (
            <Text style={{ color }}>No recorded turns</Text>
          )}
          {info.turns.map((id, i) => {
            const entry = info.previews[i];
            if (
              !entry ||
              !(entry.prompt + " " + entry.reply + " " + id)
                .toLowerCase()
                .includes(query.trim().toLowerCase())
            )
              return null;
            const open = expanded === id;
            return (
              <View
                key={id}
                style={{
                  borderLeftWidth: 2,
                  borderColor: open ? theme.colors.accent : theme.colors.border,
                  paddingLeft: 12,
                  paddingVertical: 9,
                  gap: 6,
                }}
              >
                <Pressable
                  onPress={() => {
                    expand(open ? "" : id);
                    if (!open && info.id !== id) void load("read", id);
                  }}
                >
                  <Text
                    style={{
                      color: theme.colors.accent,
                      fontSize: 12,
                      fontWeight: "600",
                    }}
                  >
                    {open ? "▾" : "▸"}{" "}
                    {id === "Unmatched"
                      ? "Unmatched events"
                      : "Turn " + (info.turns.length - i)}{" "}
                    · {entry.tools} tools{" "}
                    {entry.calls > 0 ? " · " + entry.calls + " calls" : ""}
                  </Text>
                  <Text
                    numberOfLines={open ? 1 : 2}
                    style={{ color, fontWeight: "600", paddingVertical: 5 }}
                  >
                    {entry.prompt || "Session activity"}
                  </Text>
                  {!open && entry.reply && (
                    <Text
                      numberOfLines={3}
                      style={{ color: theme.colors.foregroundMuted }}
                    >
                      {entry.reply}
                    </Text>
                  )}
                </Pressable>
                {open &&
                  (info.id === id && info.record ? (
                    <>
                      {button("Open raw JSON ↗", () =>
                        c
                          .workspaceLayout(workspaceId)
                          .open(
                            { panelId: "raw", params: { agent, turn: id } },
                            { placement: { type: "focused" } },
                          ),
                      )}
                      <Text style={{ color: theme.colors.foregroundMuted }}>
                        {info.record.observedCalls
                          ? info.record.observedCalls + " captured requests"
                          : "Request details unavailable"}
                      </Text>
                      {info.record.lastProviderUsage && (
                        <Tree
                          name="Provider token usage"
                          value={info.record.lastProviderUsage}
                          theme={theme}
                        />
                      )}
                      {Object.keys(info.record.tokenTotals || {}).length >
                        0 && (
                        <Tree
                          name="Captured token totals"
                          value={info.record.tokenTotals}
                          theme={theme}
                        />
                      )}
                      {info.record.timeline.map((event: any, n: number) => {
                        const title =
                          (
                            {
                              user_message: "You",
                              assistant_message: "Assistant",
                              tool_call: event.name || "Tool",
                              reasoning: "Reasoning",
                              error: "Error",
                            } as Record<string, string>
                          )[event.type] ||
                          String(event.type || "Event").replaceAll("_", " ");
                        return (
                          <View
                            key={n}
                            style={{
                              padding: 9,
                              backgroundColor: theme.colors.surface1,
                              borderRadius: 8,
                              gap: 4,
                            }}
                          >
                            <Text
                              style={{
                                color: theme.colors.accent,
                                fontWeight: "600",
                              }}
                            >
                              {title}
                              {event.status ? " · " + event.status : ""}
                            </Text>
                            {event.text && (
                              <Text
                                selectable
                                style={{ color, lineHeight: 19 }}
                              >
                                {String(event.text)}
                              </Text>
                            )}
                            {event.type === "tool_call" && (
                              <Tree
                                name="Input and result"
                                value={event}
                                theme={theme}
                                depth={1}
                              />
                            )}
                            {!event.text && event.type !== "tool_call" && (
                              <Tree
                                name="Details"
                                value={event}
                                theme={theme}
                                depth={1}
                              />
                            )}
                          </View>
                        );
                      })}
                      {info.record.modelCalls.map((call: any, n: number) => (
                        <Tree
                          key={n}
                          name={
                            "Request " +
                            (n + 1) +
                            " · " +
                            call.route +
                            " · HTTP " +
                            call.status
                          }
                          value={call}
                          theme={theme}
                          depth={1}
                        />
                      ))}
                      <Tree
                        name="All fields"
                        value={info.record}
                        theme={theme}
                        depth={1}
                      />
                    </>
                  ) : (
                    <Text style={{ color }}>{error || "Loading…"}</Text>
                  ))}
              </View>
            );
          })}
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
          <Screen
            workspaceId={workspaceId}
            key={current.id}
            agent={current.id}
            theme={theme}
          />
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
  const raw = c.addWorkspacePanel({
    id: "raw",
    title: "Raw JSON",
    icon: "FileJson",
    locations: ["workspace"],
    params: z.object({ agent: z.string(), turn: z.string() }),
    identity: (p) => JSON.stringify([p.agent, p.turn]),
    Component: ({ params, theme }) => (
      <Raw agent={params.agent} turn={params.turn} theme={theme} />
    ),
  });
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
    raw();
    command();
    panel();
  };
}
