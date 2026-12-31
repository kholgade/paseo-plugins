import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
export const render = defineRpc({
  name: "diagram.render",
  input: z.object({ code: z.string().max(30000), dark: z.boolean() }),
  output: z.object({ png: z.string(), width: z.number(), height: z.number() }),
});
