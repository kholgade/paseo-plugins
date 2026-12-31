import { createServer, request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { randomBytes } from "node:crypto";
import { createGunzip, createInflate, createBrotliDecompress } from "node:zlib";
import { once } from "node:events";
export const routes = {
  claude: {
    root: "https://api.anthropic.com",
    env: "ANTHROPIC_BASE_URL",
    prefix: "",
    paths: ["/v1/messages", "/v1/messages/count_tokens"],
  },
  codex: {
    root: "https://api.openai.com",
    env: "OPENAI_BASE_URL",
    prefix: "/v1",
    paths: ["/v1/responses", "/v1/responses/compact", "/v1/models"],
  },
  local: {
    root: "http://127.0.0.1:11434",
    env: "OLLAMA_HOST",
    prefix: "",
    paths: [
      "/api/chat",
      "/api/embed",
      "/api/generate",
      "/api/tags",
      "/api/show",
      "/api/version",
      "/api/ps",
      "/v1/chat/completions",
      "/v1/models",
      "/v1/responses",
    ],
  },
  cloud: {
    root: "https://ollama.com",
    env: "OLLAMA_HOST",
    prefix: "",
    paths: [
      "/api/chat",
      "/api/embed",
      "/api/generate",
      "/api/tags",
      "/api/show",
      "/api/version",
      "/v1/chat/completions",
      "/v1/models",
      "/v1/responses",
    ],
  },
};
export type Route = keyof typeof routes;
export function clean(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        /authorization|cookie|api[-_]?key|password|secret|access_token|refresh_token|credential|private_key/i.test(
          k,
        )
          ? "[redacted]"
          : clean(v),
      ]),
    );
  if (typeof value === "string")
    return value
      .replace(
        /(?:Bearer\s+|sk-|gh[pousr]_|github_pat_)[\w.+\/=-]+/gi,
        "[redacted]",
      )
      .replace(
        /((?:[\w-]*(?:token|secret|password|api_key|authorization))\s*[:=]\s*)[^\s,;]+/gi,
        "$1[redacted]",
      );
  return value;
}
export function decode(text: string) {
  try {
    return JSON.parse(text);
  } catch {}
  return text.split(/\r?\n/).flatMap((line) => {
    const part = line.replace(/^data:\s*/, "");
    if (!part || part === "[DONE]" || /^(event:|:)/.test(part)) return [];
    try {
      return [JSON.parse(part)];
    } catch {
      return ["[unparsed frame omitted]"];
    }
  });
}
export function usage(reply: any) {
  const frames = Array.isArray(reply) ? reply : [reply];
  const counts: Record<string, number> = {};
  for (const f of frames) {
    const u = f?.response?.usage ?? f?.message?.usage ?? f?.usage ?? f;
    const fields = {
      input: u?.input_tokens ?? u?.prompt_tokens ?? u?.prompt_eval_count,
      output: u?.output_tokens ?? u?.completion_tokens ?? u?.eval_count,
      cacheRead:
        u?.cache_read_input_tokens ??
        u?.input_tokens_details?.cached_tokens ??
        u?.prompt_tokens_details?.cached_tokens,
      cacheWrite: u?.cache_creation_input_tokens,
      total: u?.total_tokens,
    };
    for (const [k, v] of Object.entries(fields))
      if (typeof v === "number") counts[k] = v;
  }
  if (
    counts.total === undefined &&
    counts.input !== undefined &&
    counts.output !== undefined
  )
    counts.total =
      counts.input +
      counts.output +
      (counts.cacheWrite || 0) +
      (frames.some(
        (f) =>
          f?.message?.usage?.cache_read_input_tokens != null ||
          f?.usage?.cache_read_input_tokens != null,
      )
        ? counts.cacheRead || 0
        : 0);
  return Object.keys(counts).length ? counts : null;
}
export async function listen(
  route: Route,
  snapshot: () => string | null,
  save: (record: any) => void,
  upstream = routes[route].root,
) {
  const key = "/" + randomBytes(32).toString("hex");
  const { paths, prefix } = routes[route];
  const server = createServer((req, res) => {
    const path = req.url?.slice(key.length).split("?")[0] || "";
    if (
      !req.url?.startsWith(key + "/") ||
      !paths.includes(path) ||
      !["GET", "POST"].includes(req.method || "")
    ) {
      res.writeHead(404).end();
      return;
    }
    const turn = snapshot();
    const start = Date.now();
    const headers = {
      ...req.headers,
      host: new URL(upstream).host,
      "accept-encoding": "identity",
    };
    delete headers.connection;
    const outbound = (
      upstream.startsWith("https:") ? httpsRequest : httpRequest
    )(upstream + req.url.slice(key.length), { method: req.method, headers });
    const fail = () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
      outbound.destroy();
    };
    outbound.on("error", fail);
    res.on("close", () => {
      if (!res.writableFinished) outbound.destroy();
    });
    const incoming: Buffer[] = [],
      outgoing: Buffer[] = [];
    let bytes = 0,
      truncated = false;
    function collect(list: Buffer[]) {
      return (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes <= 8388608) list.push(chunk);
        else truncated = true;
      };
    }
    req.on("data", collect(incoming));
    req.on("error", fail);
    req.pipe(outbound);
    outbound.on("response", (response) => {
      res.writeHead(response.statusCode || 502, response.headers);
      const encoding = response.headers["content-encoding"];
      const decoder =
        encoding === "gzip"
          ? createGunzip()
          : encoding === "br"
            ? createBrotliDecompress()
            : encoding === "deflate"
              ? createInflate()
              : null;
      const stream = decoder ? response.pipe(decoder) : response;
      stream.on("data", collect(outgoing));
      stream.on("error", () => {
        truncated = true;
      });
      response.on("error", fail);
      let recorded = false;
      function record(incomplete: boolean) {
        if (recorded || req.method !== "POST") return;
        recorded = true;
        const reply = decode(Buffer.concat(outgoing).toString());
        const body = Buffer.concat(incoming)
          .toString()
          .replaceAll(key, "/[endpoint]");
        try {
          save(
            clean({
              turn,
              start,
              route,
              path,
              status: response.statusCode,
              requestId:
                response.headers["x-request-id"] ||
                response.headers["request-id"],
              incomplete: incomplete || truncated,
              request: decode(body),
              response: reply,
              usage: usage(reply),
            }),
          );
        } catch {
          /* storage failures must never break provider streaming */
        }
      }
      stream.on("end", () => record(false));
      response.on("aborted", () => record(true));
      response.pipe(res);
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw Error("No loopback endpoint");
  return {
    url: "http://127.0.0.1:" + address.port + key + prefix,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
