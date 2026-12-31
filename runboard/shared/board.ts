import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
const status = z.enum(["planned", "working", "blocked", "question", "done"]);
const label = z.string().trim().min(1).max(120);
const note = z.string().trim().max(1200);
export const task = z.object({
  id: z.string(),
  title: label,
  status,
  progress: z.number().int().min(0).max(100),
  note,
  deliverable: z.string().max(600),
  agentId: z.string().nullable(),
  owner: z.string(),
  updated: z.number(),
  running: z.boolean(),
  revision: z.number(),
});
export type Task = z.infer<typeof task>;
export const board = z.object({
  tasks: z.array(task),
  history: z.array(z.object({ at: z.number(), text: z.string() })),
});
export type Board = z.infer<typeof board>;
export const report = z
  .object({
    title: label,
    status,
    progress: z.number().int().min(0).max(100),
    note: note.optional(),
    deliverable: z.string().trim().max(600).optional(),
  })
  .refine(
    (x) => !["blocked", "question"].includes(x.status) || !!x.note,
    "Include the blocker or question",
  );
export const inspect = defineRpc({
  name: "board.read",
  input: z.object({ workspace: z.string().min(1).max(200) }),
  output: board,
});
export const change = defineRpc({
  name: "board.edit",
  input: z.object({
    workspace: z.string().min(1).max(200),
    action: z.enum([
      "add",
      "start",
      "finish",
      "reopen",
      "remove",
      "answer",
      "clearDone",
    ]),
    id: z.string().optional(),
    revision: z.number().optional(),
    text: note.optional(),
  }),
  output: board,
});
export function totals(items: Task[], now = Date.now()) {
  const done = items.filter((t) => t.status === "done").length;
  return {
    done,
    percent: items.length
      ? Math.floor(items.reduce((n, t) => n + t.progress, 0) / items.length)
      : 0,
    attention: items.filter((t) => ["question", "blocked"].includes(t.status))
      .length,
    stale: items.filter(
      (t) => t.status === "working" && !t.running && now - t.updated >= 900000,
    ).length,
  };
}
