// Run explicitly. This sends one short real prompt per selected installed provider.
import { listen } from "../turn-inspector/server/capture.ts";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const cwd = mkdtempSync(join(tmpdir(), "paseo-probe-"));
const prompt = "Reply with exactly OK. Do not use tools.";
const cli = {
  claude: [
    "claude",
    "-p",
    prompt,
    "--no-session-persistence",
    "--tools",
    "",
    "--strict-mcp-config",
    "--mcp-config",
    '{"mcpServers":{}}',
  ],
  codex: [
    "codex",
    "exec",
    "--skip-git-repo-check",
    "--ephemeral",
    "--sandbox",
    "read-only",
    "-c",
    "mcp_servers={} ",
    prompt,
  ],
};
try {
  for (const route of process.argv.slice(2)) {
    const calls = [];
    const bridge = await listen(
      route === "chatgpt" ? "codex" : route,
      () => "probe",
      (x) => calls.push(x),
    );
    try {
      let success = false;
      if (route in cli || route === "chatgpt") {
        const [exe, ...args] = cli[route === "chatgpt" ? "codex" : route];
        if (route === "chatgpt")
          args.splice(
            1,
            0,
            "-c",
            "chatgpt_base_url=" + JSON.stringify(bridge.url),
            "-c",
            "features.responses_websockets_v2=false",
          );
        const env = {
          ...process.env,
          [route === "claude" ? "ANTHROPIC_BASE_URL" : "OPENAI_BASE_URL"]:
            bridge.url,
        };
        if (route === "chatgpt") delete env.OPENAI_BASE_URL;
        const child = spawn(exe, args, {
          cwd,
          env,
          stdio: ["ignore", "pipe", "ignore"],
          timeout: 45000,
        });
        let output = "";
        child.stdout.on("data", (d) => (output += d));
        const [exit] = await once(child, "close");
        success = exit === 0 && output.includes("OK");
      } else {
        const model =
          route === "cloud" ? process.env.CLOUD_MODEL : process.env.LOCAL_MODEL;
        if (!model) throw Error("Missing test model");
        const headers = { "content-type": "application/json" };
        if (route === "cloud") {
          if (!process.env.OLLAMA_API_KEY) throw Error("Missing cloud key");
          headers.authorization = "Bearer " + process.env.OLLAMA_API_KEY;
        }
        const res = await fetch(bridge.url + "/api/chat", {
          method: "POST",
          headers,
          body: JSON.stringify({
            model,
            messages: [{ role: "user", content: prompt }],
            stream: true,
          }),
          signal: AbortSignal.timeout(45000),
        });
        const text = await res.text();
        success = res.ok && text.includes("OK");
      }
      const verified =
        success &&
        calls.some((c) => c.status === 200 && c.usage?.total && !c.incomplete);
      console.log(
        route,
        JSON.stringify({
          success,
          verified,
          calls: calls.map((c) => [c.status, c.usage]),
        }),
      );
      if (!verified) process.exitCode = 1;
    } catch (error) {
      console.log(route, error.name);
      process.exitCode = 1;
    } finally {
      bridge.close();
    }
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
