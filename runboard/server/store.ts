import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { existsSync, writeFileSync, renameSync, readFileSync } from "node:fs";
import { board, type Board, type Task } from "../shared/board";
export function createStore(dir: string) {
  const file = (workspace: string) =>
    join(dir, createHash("sha256").update(workspace).digest("hex") + ".json");
  function read(workspace: string): Board {
    const path = file(workspace);
    return existsSync(path)
      ? board.parse(JSON.parse(readFileSync(path, "utf8")))
      : { tasks: [], history: [] };
  }
  function save(workspace: string, state: Board, event: string) {
    state.history.unshift({ text: event, at: Date.now() });
    state.history.length = Math.min(state.history.length, 25);
    const path = file(workspace);
    const data = board.parse(state);
    writeFileSync(path + ".tmp", JSON.stringify(data), { mode: 0o600 });
    renameSync(path + ".tmp", path);
    return data;
  }
  function update(
    workspace: string,
    input: Pick<Task, "title" | "status" | "progress"> & Partial<Task>,
    actor: string,
  ) {
    const state = read(workspace);
    const index = state.tasks.findIndex(
      (t) =>
        t.agentId === (input.agentId ?? null) &&
        t.title.toLowerCase() === input.title.toLowerCase(),
    );
    const old = index < 0 ? undefined : state.tasks[index];
    if (!old && state.tasks.length >= 150)
      throw Error("Clear completed work first");
    const item: Task = {
      id: randomUUID(),
      agentId: null,
      owner: "You",
      running: false,
      deliverable: "",
      ...old,
      ...input,
      progress: input.status === "done" ? 100 : Math.min(99, input.progress),
      note: input.note || "",
      revision: (old?.revision || 0) + 1,
      updated: Date.now(),
    };
    if (old) state.tasks.splice(index, 1);
    state.tasks.unshift(item);
    return save(
      workspace,
      state,
      actor + " · " + item.title + " → " + item.status,
    );
  }
  return { read, save, update };
}
