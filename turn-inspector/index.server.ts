import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  unlinkSync,
  appendFileSync,
  chmodSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import { inspect } from "./shared/inspect";
import { clean, listen, routes, type Route } from "./server/capture";
export default function contribute(s: PluginServerContext) {
  chmodSync(s.dataDir, 0o700);
  const active = new Map<string, string | null>();
  const endpoints = new Map<string, Awaited<ReturnType<typeof listen>>>();
  const file = (agent: string) =>
    join(s.dataDir, encodeURIComponent(agent) + ".jsonl");
  const config = (agent: string) => file(agent) + ".route";
  function mode(agent: string) {
    const path = config(agent);
    return existsSync(path) ? readFileSync(path, "utf8") : "auto";
  }
  function persist(id: string, row: unknown) {
    const path = file(id);
    if (!existsSync(path) || statSync(path).size < 32 * 1024 * 1024) {
      appendFileSync(path, JSON.stringify(row) + "\n", { mode: 0o600 });
    }
  }
  s.addHook("agent.turn.before", async ({ agent, turnId }) => {
    active.set(agent.id, turnId);
  });
  s.addHook("agent.turn.after", async ({ agent, turnId }, { paseo }) => {
    if (active.get(agent.id) === turnId) active.delete(agent.id);
    if (!turnId || mode(agent.id) === "off") return;
    const handle = paseo.agents.ref(agent.id);
    const page = await handle.timeline.refetch({
      direction: "tail",
      limit: 1,
      wholeTurns: true,
    });
    const tail = page.entries.at(-1);
    if (
      tail?.turnId !== turnId ||
      handle.activeTurn ||
      !handle.lastUsage ||
      mode(agent.id) === "off"
    )
      return;
    persist(agent.id, {
      kind: "sessionUsage",
      turn: turnId,
      usage: handle.lastUsage,
    });
  });
  s.addHook("agent.close.after", async ({ agent }) => {
    active.delete(agent.id);
    endpoints.get(agent.id)?.close();
    endpoints.delete(agent.id);
  });
  s.addHook("agent.open.before", async ({ request }) => {
    const id = request.agentId;
    const provider = request.provider.toLowerCase();
    const detected = provider.startsWith("claude")
      ? "claude"
      : provider.startsWith("codex")
        ? "codex"
        : provider.includes("ollama")
          ? (request.env.OLLAMA_HOST || process.env.OLLAMA_HOST || "").replace(
              /\/$/,
              "",
            ) === routes.cloud.root
            ? "cloud"
            : "local"
          : "off";
    const route = (mode(id) === "auto" ? detected : mode(id)) as Route;
    if (request.purpose !== "interactive" || !Object.hasOwn(routes, route))
      return;
    if (
      (route === "local" || route === "cloud") &&
      !request.provider.toLowerCase().includes("ollama")
    )
      return;
    const env = routes[route].env;
    const expected = routes[route].root + routes[route].prefix;
    const base = request.env[env] || process.env[env];
    if (
      base &&
      base.replace(/\/$/, "") !== expected &&
      !(route === "local" && base === "http://localhost:11434")
    )
      return;
    if (
      (route === "codex" && !request.provider.startsWith("codex")) ||
      (route === "claude" && !request.provider.startsWith("claude"))
    )
      return;
    const endpoint = await listen(
      route,
      () => active.get(id) || null,
      (row) => {
        if (
          ["auto", route].includes(mode(id)) &&
          endpoints.get(id) === endpoint
        )
          persist(id, row);
      },
    );
    endpoints.get(id)?.close();
    endpoints.set(id, endpoint);
    return { ...request, env: { ...request.env, [env]: endpoint.url } };
  });
  s.handle(
    inspect,
    async ({ agent, action, page, turn }, { paseo, origin, account }) => {
      if (account.id !== "owner") throw Error("Owner only");
      if (origin.transport !== "local_ipc" && origin.transport !== "direct")
        throw Error("Local desktop required");
      const path = file(agent);
      if (action === "delete") {
        writeFileSync(config(agent), "off", { mode: 0o600 });
        if (existsSync(path)) unlinkSync(path);
      } else if (action !== "read")
        writeFileSync(config(agent), action, { mode: 0o600 });
      const timeline = await paseo.agents.ref(agent).timeline.fetchAll();
      const calls: any[] = existsSync(path)
        ? readFileSync(path, "utf8")
            .trim()
            .split("\n")
            .flatMap((line) => {
              try {
                return [JSON.parse(line)];
              } catch {
                return [];
              }
            })
        : [];
      const turns = new Map<string, unknown[]>();
      for (const e of timeline.entries) {
        const key = e.turnId || "Unmatched";
        if (!turns.has(key)) turns.set(key, []);
        turns.get(key)!.push(clean(e.item));
      }
      for (const call of calls)
        if (!turns.has(call.turn || "Unmatched"))
          turns.set(call.turn || "Unmatched", []);
      const ids = Array.from(turns.keys()).reverse();
      const previews = ids.map((id) => {
        const events = turns.get(id) as any[];
        const preview = (role: string) => {
          const item = events.findLast((e) => e?.type === role + "_message");
          return String(item?.text || item?.content || "")
            .replace(/\s+/g, " ")
            .slice(0, 180);
        };
        return {
          prompt: preview("user"),
          reply: preview("assistant"),
          tools: events.filter((e) => e?.type === "tool_call").length,
          calls: calls.filter(
            (c) => (c.turn || "Unmatched") === id && c.kind !== "sessionUsage",
          ).length,
        };
      });
      const selected = turn ?? ids[0];
      const report = Array.from(turns)
        .filter(([id]) => id === selected)
        .map(([id, items]) => {
          const observed = calls.filter((c) => (c.turn || "Unmatched") === id);
          const matching = observed.filter((c) => c.kind !== "sessionUsage");
          const lastProviderUsage = observed.findLast(
            (c) => c.kind === "sessionUsage",
          )?.usage;
          const tokenTotals: Record<string, number> = {};
          for (const call of matching)
            for (const [key, n] of Object.entries(call.usage || {}))
              if (typeof n === "number")
                tokenTotals[key] = (tokenTotals[key] || 0) + n;
          return JSON.stringify(
            {
              turn: id,
              lastProviderUsage,
              observedCalls: matching.length,
              missingUsage: matching.filter((c) => !c.usage || c.incomplete)
                .length,
              tokenTotals,
              coverage:
                matching.length && id !== "Unmatched"
                  ? "Observed calls, timing correlation"
                  : "Incomplete or uncertain",
              timeline: items,
              modelCalls: matching,
            },
            null,
            2,
          );
        })
        .reverse()
        .join("\n");
      return {
        enabled: mode(agent),
        observed: calls.filter((c) => c.kind !== "sessionUsage").length,
        turns: ids,
        previews,
        report: report.slice(page * 32000, (page + 1) * 32000),
        more: report.length > (page + 1) * 32000,
      };
    },
  );
  return () => {
    for (const e of endpoints.values()) e.close();
  };
}
