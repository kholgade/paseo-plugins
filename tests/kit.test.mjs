import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { match } from "../voice-control/shared/control.ts";
import {
  listen,
  decode,
  usage,
  clean,
} from "../turn-inspector/server/capture.ts";

test("voice resolves IDs, disambiguates duplicate names across projects and rejects missing targets", () => {
  const spaces = [
    { id: "1", name: "main", project: "client" },
    { id: "2", name: "main", project: "server" },
  ];
  const names = (x) => [x.name, x.project + " / " + x.name];
  assert.throws(() => match(spaces, "Main", names), /which/i);
  assert.throws(() => match(spaces, "absent", names));
  assert.equal(match(spaces, "SERVER / main", names).id, "2");
  assert.equal(match(spaces, "1", names).project, "client");
});
test("usage aggregates streamed Claude cache writes/reads and avoids double counting Codex cached input", () => {
  assert.equal(
    usage(
      decode(
        'event: message_start\ndata: {"message":{"usage":{"input_tokens":7,"cache_creation_input_tokens":2,"cache_read_input_tokens":8}}}\n\ndata: {"usage":{"output_tokens":4}}\n',
      ),
    ).total,
    21,
  );
  assert.equal(
    usage({
      response: {
        usage: {
          input_tokens: 8,
          output_tokens: 1,
          input_tokens_details: { cached_tokens: 5 },
        },
      },
    }).total,
    9,
  );
  assert.equal(usage({ done: true }), null);
  assert.ok(
    !JSON.stringify(
      clean({
        Authorization: "hidden",
        api_key: "hidden",
        text: "Bearer hidden",
      }),
    ).includes("hidden"),
  );
});
for (const [route, path, reply] of [
  [
    "claude",
    "/v1/messages",
    'data: {"message":{"usage":{"input_tokens":6}}}\n\ndata: {"usage":{"output_tokens":2}}\n\n',
  ],
  [
    "codex",
    "/responses",
    'data: {"response":{"usage":{"input_tokens":6,"output_tokens":2}}}\n\n',
  ],
  [
    "local",
    "/api/chat",
    '{"message":{"content":"OK"}}\n{"done":true,"prompt_eval_count":6,"eval_count":2}\n',
  ],
  [
    "cloud",
    "/api/chat",
    '{"message":{"content":"OK"},"prompt_eval_count":6,"eval_count":2}',
  ],
])
  test(
    route + " HTTP fixture streams, preserves retries and isolates secrets",
    async (t) => {
      let n = 0;
      const local = createServer(async (req, res) => {
        for await (const data of req) {
        }
        res.writeHead(n++ === 0 ? 429 : 200, { "x-request-id": "call-" + n });
        res.write(reply.slice(0, 7));
        res.end(reply.slice(7));
      });
      local.listen(0, "127.0.0.1");
      await once(local, "listening");
      t.after(() => local.close());
      const saved = [];
      const relay = await listen(
        route,
        () => "turn1",
        (row) => saved.push(row),
        "http://127.0.0.1:" + local.address().port,
      );
      t.after(() => relay.close());
      assert.equal((await fetch(new URL(path, relay.url))).status, 404);
      for (const status of [429, 200]) {
        const result = await fetch(relay.url + path, {
          method: "POST",
          headers: { authorization: "Bearer do-not-store" },
          body: JSON.stringify({
            system: "test",
            messages: [{ role: "tool", content: "result" }],
          }),
        });
        assert.equal(result.status, status);
        assert.equal(await result.text(), reply);
      }
      assert.equal(saved.length, 2);
      assert.equal(saved[1].turn, "turn1");
      assert.equal(saved[1].request.system, "test");
      assert.equal(saved[1].usage.total, 8);
      assert.equal(saved[1].request.messages[0].role, "tool");
      assert.ok(!JSON.stringify(saved).includes("do-not-store"));
    },
  );
test("Chrome renders Mermaid and rejects malformed syntax", () => {
  const render = (code) =>
    spawnSync(process.execPath, ["mermaid/render.mjs"], {
      input: JSON.stringify({ code, dark: true }),
      encoding: "utf8",
      timeout: 22000,
    });
  const result = render("sequenceDiagram\nAlice->>Bob: Test");
  assert.equal(result.status, 0, result.stderr);
  assert.ok(JSON.parse(result.stdout).png.startsWith("iVBOR"));
  assert.notEqual(render("graph LR; A-->[").status, 0);
});
