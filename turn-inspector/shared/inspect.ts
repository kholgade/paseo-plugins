import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
export const inspect = defineRpc({
  name: "turn.inspect",
  input: z.object({
    agent: z.string().regex(/^[A-Za-z0-9_-]{1,160}$/),
    action: z.enum([
      "auto",
      "read",
      "delete",
      "off",
      "claude",
      "codex",
      "local",
      "cloud",
    ]),
    turn: z.string().optional(),
    page: z.number().int().nonnegative().default(0),
  }),
  output: z.object({
    enabled: z.string(),
    observed: z.number(),
    report: z.string(),
    turns: z.array(z.string()),
    previews: z.array(
      z.object({
        prompt: z.string(),
        reply: z.string(),
        tools: z.number(),
        calls: z.number(),
      }),
    ),
    more: z.boolean(),
  }),
});
