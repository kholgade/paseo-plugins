import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
export const command = z.object({
  action: z.enum([
    "commands",
    "run",
    "list",
    "workspace",
    "project",
    "createWorkspace",
    "agent",
    "newAgent",
    "prompt",
    "status",
    "cancel",
    "terminal",
    "browser",
    "tabs",
    "focus",
    "close",
    "split",
    "closePane",
    "explorer",
  ]),
  target: z.string().optional(),
  workspace: z.string().optional(),
  value: z.string().optional(),
});
export type Command = z.infer<typeof command>;
export const channel = defineSubscription({
  name: "control.listen",
  input: z.object({ agent: z.string() }),
  event: z.object({
    id: z.string(),
    command,
    expires: z.number(),
    cancelled: z.boolean().optional(),
  }),
});
export const reply = defineRpc({
  name: "control.reply",
  input: z.object({ id: z.string(), result: z.string() }),
  output: z.boolean(),
});
export function match<T extends { id: string }>(
  items: readonly T[],
  query: string | undefined,
  names: (item: T) => string[],
) {
  if (!query?.trim()) throw Error("Ask for the target name");
  const exact = items.find((i) => i.id === query);
  if (exact) return exact;
  const key = query.trim().toLowerCase();
  const matches = items.filter((i) =>
    names(i).some((n) => n.toLowerCase() === key),
  );
  if (matches.length !== 1)
    throw Error(
      matches.length
        ? "Ask which one: " +
            matches.map((i) => names(i).join(" / ") + " " + i.id).join(", ")
        : "No match. List available targets.",
    );
  return matches[0];
}
