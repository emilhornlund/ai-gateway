// Copied only into the disposable smoke container's tmpfs.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runTurn } from "/app/dist/providers/codex-turn.js";
import { Codex } from "/app/node_modules/@openai/codex-sdk/dist/index.js";
process.once("message", async (job) => {
  await writeFile(
    join(process.env.CODEX_HOME, "worker.json"),
    JSON.stringify({ pid: process.pid, scratch: process.cwd() }),
  );
  const port = Number(job.prompt);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("Invalid fixture port");
  await runTurn(
    { ...job, prompt: "fixture" },
    process.cwd(),
    process.env.CODEX_HOME,
    new AbortController().signal,
    (options) =>
      new Codex({
        ...options,
        config: {
          ...options.config,
          model_provider: "fixture",
          model_providers: {
            fixture: {
              name: "fixture",
              base_url: "http://127.0.0.1:" + port + "/v1",
              wire_api: "responses",
              request_max_retries: 0,
              stream_max_retries: 0,
            },
          },
        },
      }),
  );
});
