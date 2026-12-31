import type { PluginServerContext } from "@getpaseo/plugin/server";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { render } from "./shared/render";
export default function contribute(server: PluginServerContext) {
  let tail = Promise.resolve();
  server.handle(render, (input) => {
    const job = tail.then(
      () =>
        new Promise<{ png: string; width: number; height: number }>(
          (resolve, reject) => {
            const dir = join(homedir(), ".paseo-kits", "mermaid");
            const child = spawn(join(dir, "node"), [join(dir, "render.mjs")], {
              timeout: 25000,
              stdio: ["pipe", "pipe", "ignore"],
            });
            let data = "";
            child.stdout.setEncoding("utf8").on("data", (chunk) => {
              data += chunk;
            });
            child.on("error", reject);
            child.stdin.on("error", reject);
            child.on("close", () => {
              try {
                resolve(JSON.parse(data));
              } catch {
                reject(Error("Diagram unavailable"));
              }
            });
            child.stdin.end(JSON.stringify(input));
          },
        ),
    );
    tail = job.then(
      () => {},
      () => {},
    );
    return job;
  });
  return () => {};
}
