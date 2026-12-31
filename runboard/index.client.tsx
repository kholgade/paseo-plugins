import type {
  PluginClientContext,
  PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { useAgent, useAgents, useWorkspace } from "@getpaseo/plugin/client";
import { useState, useEffect, useRef } from "react";
import { View, Pressable, Text, TextInput, ScrollView } from "react-native";
import { change, inspect, totals, type Board, type Task } from "./shared/board";

const priority = { question: 0, blocked: 1, working: 2, planned: 3, done: 4 };
const labels = {
  question: "Needs an answer",
  blocked: "Blocked",
  working: "In progress",
  planned: "Planned",
  done: "Complete",
};
function age(at: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - at) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return minutes + "m ago";
  return minutes < 1440
    ? Math.floor(minutes / 60) + "h ago"
    : Math.floor(minutes / 1440) + "d ago";
}
export default function contribute(c: PluginClientContext) {
  function Session({
    refId,
    theme,
    navigation,
  }: Pick<PluginWorkspacePanelProps, "theme" | "navigation"> & {
    refId: string;
  }) {
    const a = useAgent(refId);
    const space = useWorkspace(a?.workspaceId || "");
    if (!a) return null;
    const color =
      a.requiresAttention || a.status === "error"
        ? theme.colors.accent
        : theme.colors.foregroundMuted;
    const state =
      a.attentionReason === "permission"
        ? "Approval needed"
        : a.status === "idle" && a.backgroundWork?.count
          ? "Background work"
          : a.status;
    return (
      <Pressable
        disabled={!navigation}
        onPress={() =>
          navigation?.openAgent({
            agentId: a.id,
            serverId: a.hostId,
            focusHost: true,
          })
        }
        style={{
          paddingVertical: 9,
          borderBottomWidth: 1,
          borderColor: theme.colors.border,
          gap: 3,
        }}
      >
        <Text
          numberOfLines={1}
          style={{ color: theme.colors.foreground, fontWeight: "600" }}
        >
          {a.title || "Untitled chat"}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 12, color }}>
          {state} · {space?.projectDisplayName || space?.name || a.cwd} ·{" "}
          {a.provider} · {age(Date.parse(a.lastActivityAt))}
        </Text>
      </Pressable>
    );
  }
  function Sessions({ theme, navigation }: PluginWorkspacePanelProps) {
    const sessions = useAgents({
      where: (a) =>
        a.status !== "closed" &&
        (!a.background ||
          a.status === "running" ||
          a.status === "initializing" ||
          a.requiresAttention ||
          a.backgroundWork.count > 0),
      orderBy: ["lastActivityAt", "desc"],
    });
    const [all, setAll] = useState(true);
    const live = useAgents({
      where: (a) =>
        a.status !== "closed" &&
        (a.status === "running" ||
          a.status === "initializing" ||
          a.requiresAttention ||
          a.backgroundWork.count > 0),
      orderBy: ["lastActivityAt", "desc"],
    });
    const rows = all ? sessions : live;
    return (
      <View
        style={{
          backgroundColor: theme.colors.surface1,
          borderRadius: 12,
          padding: 12,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text
            style={{
              color: theme.colors.foreground,
              fontWeight: "600",
              flex: 1,
            }}
          >
            Sessions · {live.length} active
          </Text>
          <Pressable onPress={() => setAll(!all)}>
            <Text style={{ color: theme.colors.accent, padding: 6 }}>
              {all ? "Active only" : "All open"}
            </Text>
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: 265 }} nestedScrollEnabled>
          {rows.map((a) => (
            <Session
              key={a.key}
              refId={a.id}
              theme={theme}
              navigation={navigation}
            />
          ))}
        </ScrollView>
        {!rows.length && (
          <Text style={{ color: theme.colors.foregroundMuted }}>
            No matching sessions
          </Text>
        )}
      </View>
    );
  }
  function Dashboard(props: PluginWorkspacePanelProps) {
    const { workspaceId, theme, navigation } = props;
    const [board, setBoard] = useState<Board>({ tasks: [], history: [] });
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [draft, setDraft] = useState("");
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [filter, setFilter] = useState("Open");
    const [summary, showSummary] = useState(false);
    const [busy, setBusy] = useState(false);
    const serial = useRef(0);
    const lock = useRef(false);
    const colors = theme.colors;
    const ink = colors.foreground,
      sub = colors.foregroundMuted;
    const dark = theme.appearance === "dark";
    const tint = {
      working: colors.accent,
      done: dark ? "#62d6ab" : "#08775a",
      blocked: dark ? "#ff9486" : "#b33524",
      question: dark ? "#f4c76e" : "#955900",
      planned: sub,
    };
    async function refresh() {
      if (lock.current) return;
      const ticket = ++serial.current;
      try {
        const next = await c.rpc(inspect, { workspace: workspaceId });
        if (ticket === serial.current) {
          setBoard(next);
          setError("");
        }
      } catch (e) {
        if (ticket === serial.current) setError(String(e));
      } finally {
        if (ticket === serial.current) setLoading(false);
      }
    }
    useEffect(() => {
      void refresh();
      const timer = setInterval(refresh, 3000);
      return () => {
        clearInterval(timer);
        serial.current++;
      };
    }, [workspaceId]);
    async function edit(
      action:
        | "add"
        | "start"
        | "finish"
        | "reopen"
        | "answer"
        | "remove"
        | "clearDone",
      task?: Task,
    ) {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      const ticket = ++serial.current;
      try {
        const next = await c.rpc(change, {
          workspace: workspaceId,
          action,
          id: task?.id,
          revision: task?.revision,
          text: action === "add" ? draft : task ? answers[task.id] : undefined,
        });
        if (ticket !== serial.current) return;
        setBoard(next);
        setError("");
        if (action === "add") {
          setDraft("");
          setFilter("Open");
        }
        if (task) setAnswers((a) => ({ ...a, [task.id]: "" }));
      } catch (e) {
        setError(String(e));
      } finally {
        lock.current = false;
        setBusy(false);
      }
    }
    const { done, percent, attention, stale } = totals(board.tasks);
    const list = board.tasks
      .filter(
        (t) =>
          filter === "All" ||
          (filter === "Open" && t.status !== "done") ||
          (filter === "Needs you" &&
            ["question", "blocked"].includes(t.status)) ||
          (filter === "Done" && t.status === "done"),
      )
      .sort((a, b) => priority[a.status] - priority[b.status]);
    function button(title: string, run: () => void, selected = false) {
      return (
        <Pressable
          key={title}
          accessibilityRole="button"
          disabled={busy}
          onPress={run}
          style={({ pressed }) => ({
            opacity: pressed || busy ? 0.55 : 1,
            borderRadius: 7,
            paddingHorizontal: 9,
            paddingVertical: 6,
            backgroundColor: selected ? colors.accent : colors.surface2,
          })}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              color: selected ? colors.accentForeground : ink,
            }}
          >
            {title}
          </Text>
        </Pressable>
      );
    }
    const input = {
      color: ink,
      backgroundColor: colors.surface0,
      borderColor: colors.border,
      borderWidth: 1,
      padding: 9,
      borderRadius: 8,
      fontSize: 13,
    };
    const line = {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 6,
      flexWrap: "wrap" as const,
    };
    function track(progress: number, color: string, height: number) {
      return (
        <View
          style={{
            backgroundColor: colors.surface2,
            height,
            borderRadius: 9,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              backgroundColor: color,
              width: (progress + "%") as `${number}%`,
              height,
            }}
          />
        </View>
      );
    }
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 13 }}>
        <View style={line}>
          <Text
            style={{ color: ink, fontSize: 20, fontWeight: "700", flex: 1 }}
          >
            Runboard
          </Text>
          {button("Refresh", () => void refresh())}
        </View>
        {error && (
          <Text selectable style={{ color: tint.blocked }}>
            {error}
          </Text>
        )}
        <Sessions {...props} />
        {loading ? (
          <Text style={{ color: sub }}>Loading tasks…</Text>
        ) : (
          <>
            <View
              style={{
                backgroundColor: colors.surface1,
                borderRadius: 14,
                padding: 15,
                gap: 10,
              }}
            >
              <View style={line}>
                <Text style={{ color: ink, fontSize: 32, fontWeight: "700" }}>
                  {percent}%
                </Text>
                <Text style={{ color: sub }}>
                  {done} of {board.tasks.length} complete
                </Text>
              </View>
              {track(percent, tint.done, 7)}
              <View style={line}>
                <Text style={{ color: attention ? tint.question : sub }}>
                  {attention} need you
                </Text>
                <Text style={{ color: sub }}>
                  ·{" "}
                  {
                    board.tasks.filter((t) => t.running && t.status !== "done")
                      .length
                  }{" "}
                  active tasks
                </Text>
                {stale > 0 && (
                  <Text style={{ color: tint.blocked }}>
                    · {stale} quiet for 15m+
                  </Text>
                )}
              </View>
            </View>
            <View style={line}>
              <TextInput
                style={{ ...input, flex: 1 }}
                placeholder="Add a task"
                placeholderTextColor={sub}
                maxLength={120}
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={() => void edit("add")}
              />
              {button("Add", () => void edit("add"), !!draft.trim())}
            </View>
            <View style={line}>
              {["Open", "Needs you", "Done", "All"].map((name) =>
                button(name, () => setFilter(name), filter === name),
              )}
            </View>
            {board.tasks.length > 0 &&
              button(summary ? "Hide handoff" : "Show handoff", () =>
                showSummary(!summary),
              )}
            {summary && board.tasks.length > 0 && (
              <Text
                selectable
                style={{
                  backgroundColor: colors.surface1,
                  borderRadius: 10,
                  padding: 12,
                  lineHeight: 20,
                  color: ink,
                }}
              >
                {[
                  "Workspace handoff · " + percent + "% complete",
                  ...board.tasks
                    .slice()
                    .sort((a, b) => priority[a.status] - priority[b.status])
                    .map((t) =>
                      [
                        labels[t.status] +
                          " · " +
                          t.title +
                          " (" +
                          t.progress +
                          "%, " +
                          t.owner +
                          ")",
                        t.note,
                        t.deliverable,
                      ]
                        .filter(Boolean)
                        .join(" — "),
                    ),
                ].join("\n")}
              </Text>
            )}
            {!list.length && (
              <Text selectable style={{ color: sub, lineHeight: 20 }}>
                {board.tasks.length
                  ? "No tasks in this view."
                  : "Add a task or ask an agent in this workspace to use runboard_update for each step."}
              </Text>
            )}
            {list.map((t) => (
              <View
                key={t.id}
                style={{
                  backgroundColor: colors.surface1,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 12,
                  padding: 13,
                  gap: 9,
                }}
              >
                <View style={line}>
                  <Text
                    style={{
                      color: tint[t.status],
                      fontWeight: "600",
                      fontSize: 12,
                      flex: 1,
                    }}
                  >
                    {labels[t.status]}
                    {t.running && t.status !== "done" ? "  •  Live" : ""}
                  </Text>
                  <Text style={{ color: ink, fontWeight: "600" }}>
                    {t.progress}%
                  </Text>
                </View>
                <Text
                  selectable
                  style={{ color: ink, fontWeight: "600", fontSize: 15 }}
                >
                  {t.title}
                </Text>
                {track(t.progress, tint[t.status], 4)}
                {t.note && (
                  <Text selectable style={{ color: ink, lineHeight: 19 }}>
                    {t.note}
                  </Text>
                )}
                {t.deliverable && (
                  <Text
                    selectable
                    style={{ color: colors.accent, fontSize: 12 }}
                  >
                    {t.deliverable}
                  </Text>
                )}
                <Text style={{ color: sub, fontSize: 12 }}>
                  {t.owner} · {age(t.updated)}
                </Text>
                {t.status === "question" && (
                  <TextInput
                    multiline
                    placeholder="Answer this agent"
                    placeholderTextColor={sub}
                    style={input}
                    value={answers[t.id] || ""}
                    maxLength={1200}
                    onChangeText={(v) =>
                      setAnswers((a) => ({ ...a, [t.id]: v }))
                    }
                  />
                )}
                <View style={line}>
                  {t.status === "question" &&
                    button("Send answer", () => void edit("answer", t), true)}
                  {t.status === "planned" &&
                    button("Start", () => void edit("start", t))}
                  {t.status !== "question" &&
                    (t.status === "done"
                      ? button("Reopen", () => void edit("reopen", t))
                      : button("Mark done", () => void edit("finish", t)))}
                  {t.agentId && navigation && navigationButton(t.agentId)}
                  {!t.agentId && button("Remove", () => void edit("remove", t))}
                </View>
              </View>
            ))}
            {filter === "Done" &&
              done > 0 &&
              button("Clear completed tasks", () => void edit("clearDone"))}
            {board.history.length > 0 && (
              <Text style={{ fontWeight: "600", color: ink, paddingTop: 12 }}>
                Recent activity
              </Text>
            )}
            {board.history.map((h, i) => (
              <Text key={h.at + "-" + i} style={{ fontSize: 12, color: sub }}>
                {age(h.at)} · {h.text}
              </Text>
            ))}
          </>
        )}
      </ScrollView>
    );
    function navigationButton(id: string) {
      return button("Open agent", () => navigation?.openAgent({ agentId: id }));
    }
  }
  const panel = c.addWorkspacePanel({
    id: "board",
    title: "Runboard",
    icon: "ListChecks",
    locations: ["explorer"],
    Component: Dashboard,
  });
  const command = c.addCommandCenterItem({
    id: "show",
    title: "Open Runboard",
    icon: "ListChecks",
    context: "workspace",
    onSelect({ openPanel }) {
      openPanel("board", { location: "explorer" });
    },
  });
  return () => {
    command();
    panel();
  };
}
