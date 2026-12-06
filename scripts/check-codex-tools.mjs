import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { Codex } from "@openai/codex-sdk";
import { runTurn } from "../dist/providers/codex-turn.js";
import { zstdDecompressSync, gunzipSync } from "node:zlib";
let names;
const server = createServer(async (req, res) => {
  const parts = [];
  for await (const chunk of req) parts.push(chunk);
  let buf = Buffer.concat(parts);
  if (req.headers["content-encoding"] === "zstd") buf = zstdDecompressSync(buf);
  if (req.headers["content-encoding"] === "gzip") buf = gunzipSync(buf);
  const body = JSON.parse(buf.toString());
  names = body.tools?.map((t) => [t.type, t.name, t.tools?.map((x) => x.name)]);
  res.writeHead(400, { "content-type": "application/json" });
  res.end('{"error":{"message":"fixture finished"}}');
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const dir = await mkdtemp("/tmp/turn-");
const addr = server.address();
try {
  await runTurn(
    { prompt: "fixture", model: "gpt-5.3-codex", maxBytes: 200 },
    dir,
    dir,
    AbortSignal.timeout(15000),
    (options) =>
      new Codex({
        ...options,
        config: {
          ...options.config,
          model_provider: "fixture",
          model_providers: {
            fixture: {
              name: "fixture",
              base_url: "http://127.0.0.1:" + addr.port + "/v1",
              wire_api: "responses",
              request_max_retries: 0,
              stream_max_retries: 0,
            },
          },
        },
      }),
  );
} catch {
  // The fixture ends the turn with HTTP 400 after capturing the tool descriptors.
} finally {
  server.close();
  await rm(dir, { recursive: true, force: true });
}
if (!names) throw Error("No local fixture request reached");
const allowed = new Set(["request_user_input"]);
if (names.some(([type, name]) => type !== "function" || !allowed.has(name)))
  throw Error("Unexpected model-facing tool inventory");
console.log("Codex tool inventory passed");
