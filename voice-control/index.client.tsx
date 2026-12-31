import type {
  PluginClientContext,
  PluginChatFooterItemProps,
} from "@getpaseo/plugin/client";
import { useState, useEffect } from "react";
import { Text, Pressable, View } from "react-native";
import { channel, reply } from "./shared/control";
import { dispatch, desktop } from "./client/dispatch";
export default function contribute(c: PluginClientContext) {
  let release: (() => void) | undefined;
  let paired = "";
  const listeners = new Set<() => void>();
  let approvalId = "";
  let prompt = "",
    answer: ((yes: boolean) => void) | undefined;
  function update() {
    for (const fn of listeners) fn();
  }
  function stop() {
    release?.();
    release = undefined;
    paired = "";
    answer?.(false);
    update();
  }
  function Footer({
    agentId,
    navigation,
    theme,
    host,
  }: PluginChatFooterItemProps) {
    const [, refresh] = useState(0);
    useEffect(() => {
      const fn = () => refresh((n) => n + 1);
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    }, []);
    const button = (label: string, fn: () => void) => (
      <Pressable onPress={fn}>
        <Text style={{ color: theme.colors.foreground, padding: 6 }}>
          {label}
        </Text>
      </Pressable>
    );
    if (!navigation) return null;
    function pair() {
      stop();
      paired = agentId;
      update();
      const sub = c.subscribe(
        channel,
        { agent: agentId },
        async ({ id, command, expires, cancelled }) => {
          if (cancelled) {
            if (approvalId === id) answer?.(false);
            return;
          }
          const check = () => {
            const state = desktop()?.voice();
            if (
              state &&
              (!state.isVoiceMode ||
                state.isMuted ||
                state.activeAgentId !== agentId ||
                state.activeServerId !== host.id)
            )
              throw Error("Voice inactive on this desktop");
            if (paired !== agentId || Date.now() >= expires)
              throw Error("Expired");
          };
          let result;
          try {
            check();
            if (
              [
                "run",
                "close",
                "closePane",
                "cancel",
                "prompt",
                "createWorkspace",
                "newAgent",
                "terminal",
                "browser",
              ].includes(command.action)
            ) {
              if (answer) throw Error("Confirmation pending");
              const yes = await new Promise<boolean>((resolve) => {
                const timer = setTimeout(
                  () => answer?.(false),
                  Math.max(0, expires - Date.now()),
                );
                approvalId = id;
                prompt = JSON.stringify(command);
                answer = (ok) => {
                  clearTimeout(timer);
                  approvalId = "";
                  answer = undefined;
                  update();
                  resolve(ok);
                };
                update();
              });
              if (!yes) throw Error("Cancelled");
            }
            const here = desktop()?.workspace();
            if (
              here?.serverId === host.id &&
              !command.workspace &&
              ![
                "list",
                "project",
                "workspace",
                "createWorkspace",
                "agent",
                "status",
                "prompt",
                "cancel",
                "run",
                "commands",
              ].includes(command.action)
            )
              command.workspace = here.workspaceId;
            result = await dispatch(c, navigation!, command, check);
            if (
              desktop() &&
              ["workspace", "project", "createWorkspace"].includes(
                command.action,
              )
            ) {
              const end = Math.min(expires, Date.now() + 2000);
              while (Date.now() < end) {
                check();
                const visible = desktop()?.workspace();
                if (
                  visible?.serverId === host.id &&
                  result.endsWith(" " + visible.workspaceId)
                ) {
                  result = "Verified visible workspace " + visible.workspaceId;
                  break;
                }
                await new Promise((resolve) => setTimeout(resolve, 80));
              }
            }
          } catch (error) {
            result = String(error);
          }
          await c.rpc(reply, { id, result }).catch(() => {});
        },
      );
      release = () => sub.release();
      sub.ready.catch(() => {
        if (paired === agentId) stop();
      });
    }
    return (
      <View>
        {button(
          paired === agentId
            ? "Disconnect voice control"
            : "Pair voice control",
          paired === agentId ? stop : pair,
        )}
        {paired === agentId && answer && (
          <>
            <Text style={{ color: theme.colors.foreground }}>{prompt}</Text>
            {button("Confirm", () => answer?.(true))}
            {button("Cancel", () => answer?.(false))}
          </>
        )}
      </View>
    );
  }
  const cleanup = c.addChatFooterItem({ id: "pair", Component: Footer });
  return () => {
    stop();
    cleanup();
  };
}
