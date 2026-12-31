import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import voice from "../voice-control/index.server.ts";
import { routes } from "../turn-inspector/server/capture.ts";
import { createServer } from "node:http";
import { once } from "node:events";
import inspect from "../turn-inspector/index.server.ts";

function plugin(t, init) {
  const handlers = new Map();
  const hooks = new Map();
  const dataDir = mkdtempSync(join(tmpdir(), "paseo-test-"));
  const unload = init({
    dataDir,
    handle: (spec, handler) => handlers.set(spec.name, handler),
    addHook: (id, fn) => hooks.set(id, fn),
  });
  t.after(() => {
    unload();
    rmSync(dataDir, { recursive: true, force: true });
  });
  return { handlers, hooks };
}
const owner = {
  account: { id: "owner" },
  origin: { sessionId: "desktop", transport: "direct" },
};
test("voice commands stay in the paired session, reject stale replies, respect interruption", async (t) => {
  const { handlers, hooks } = plugin(t, voice);
  let event;
  const session = new AbortController();
  const subscribe = handlers.get("control.listen");
  const release = subscribe(
    { agent: "a" },
    {
      ...owner,
      push: async (data) => {
        event = data;
      },
      signal: session.signal,
    },
  );
  assert.throws(() => subscribe({ agent: "a" }, owner));
  const {
    tools: [tool],
  } = await hooks.get("agent.open.before")({
    request: {
      purpose: "interactive",
      tools: [],
      capabilities: { tools: true },
    },
  });
  const stop = new AbortController();
  const run = (id) =>
    tool.execute({ action: "list" }, { agent: { id }, signal: stop.signal });
  assert.match((await run("b")).text, /pair/i);
  const pending = run("a");
  const reply = handlers.get("control.reply");
  const result = { id: event.id, result: "visible" };
  assert.equal(reply(result, { origin: { sessionId: "wrong" } }), false);
  assert.equal(reply(result, owner), true);
  assert.equal((await pending).text, "visible");
  assert.equal(reply(result, owner), false);
  const next = run("a");
  stop.abort();
  assert.match((await next).text, /cancel/i);
  release();
});
test("inspector is owner-only, opt-in and deletable, with correlated turn and tool result", async (t) => {
  const { hooks, handlers } = plugin(t, inspect);
  const agent = { id: "test" };
  const read = handlers.get("turn.inspect");
  const context = {
    ...owner,
    paseo: {
      agents: {
        ref: () => ({
          activeTurn: null,
          lastUsage: { inputTokens: 17, outputTokens: 4 },
          timeline: {
            refetch: async () => ({
              entries: [
                {
                  turnId: "turn",
                  item: { type: "tool_call", result: "fixture" },
                },
              ],
            }),
          },
        }),
      },
    },
  };
  const rpc = (action) => read({ agent: agent.id, page: 0, action }, context);
  await assert.rejects(
    read(
      { agent: agent.id, page: 0, action: "read" },
      { ...context, account: { id: "guest" } },
    ),
  );
  const open = () =>
    hooks.get("agent.open.before")({
      request: {
        agentId: agent.id,
        provider: "ollama",
        purpose: "interactive",
        env: {},
      },
    });
  assert.equal(await open(), undefined);
  await rpc("local");
  const fixture = createServer((req, res) => {
    req.resume();
    res.end(JSON.stringify({ prompt_eval_count: 7 }));
  });
  fixture.listen(0, "127.0.0.1");
  await once(fixture, "listening");
  const original = routes.local.root;
  routes.local.root = "http://127.0.0.1:" + fixture.address().port;
  t.after(() => {
    routes.local.root = original;
    fixture.close();
  });
  const session = await open();
  await hooks.get("agent.turn.before")({ agent, turnId: "turn" });
  const res = await fetch(session.env.OLLAMA_HOST + "/api/embed", {
    method: "POST",
    body: JSON.stringify({ model: "paseo-nonexistent-test", input: "probe" }),
  });
  await res.text();
  await hooks.get("agent.turn.after")({ agent, turnId: "turn" }, context);
  const state = await rpc("read");
  const turn = JSON.parse(state.report);
  assert.equal(turn.observedCalls, 1);
  assert.equal(turn.lastProviderUsage.inputTokens, 17);
  assert.equal(turn.timeline[0].result, "fixture");
  assert.equal(turn.modelCalls[0].turn, "turn");
  assert.equal(JSON.parse((await rpc("delete")).report).observedCalls, 0);
  assert.equal(await open(), undefined);
});

test("voice navigates two projects, focuses and closes an exact tab, and stops before dispatch", async () => {
  const { dispatch } = await import("../voice-control/client/dispatch.ts");
  const spaces = ["web", "api"].map((id) => ({
    id,
    projectDisplayName: id,
    title: "main",
    name: "main",
  }));
  const calls = [];
  const state = {
    focusedTabId: "one",
    tabs: [
      { title: "Logs", id: "one" },
      { title: "Logs", id: "two" },
    ],
  };
  const layout = {
    get: () => state,
    focus: (id) => {
      state.focusedTabId = id;
    },
    close: (id) => {
      state.tabs = state.tabs.filter((t) => t.id !== id);
    },
  };
  const api = {
    paseo: {
      workspaces: { list: async () => ({ entries: spaces }), ref: (w) => w },
      agents: { list: async () => ({ entries: [] }) },
    },
    workspaceLayout: () => layout,
  };
  const nav = { openWorkspace: (w) => calls.push(w.workspaceId) };
  const run = (action, target, workspace, check = () => {}) =>
    dispatch(api, nav, { action, target, workspace }, check);
  await assert.rejects(run("workspace", "main"), /which/);
  await run("project", "api");
  await run("workspace", "web / main");
  assert.deepEqual(calls, ["api", "web"]);
  await assert.rejects(run("focus", "Logs", "api"), /which/);
  await run("focus", "two", "api");
  assert.equal(state.focusedTabId, "two");
  await assert.rejects(
    run("close", "one", "api", () => {
      throw Error("Interrupted");
    }),
    /Interrupted/,
  );
  assert.equal(state.tabs.length, 2);
  await run("close", "one", "api");
  assert.equal(state.tabs[0].id, "two");
});
