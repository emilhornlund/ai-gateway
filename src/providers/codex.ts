import { checkExecution } from "../admission.js";
import { execFile, fork } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, isAbsolute } from "node:path";
import { promisify } from "node:util";
import { createRequire } from "node:module";
import { z } from "zod";
import { GatewayError, usage } from "../contracts.js";
import type { Provider, ExecutionContext } from "../registry.js";
import type { jobSchema } from "./codex-turn.js";
const response = z.union([
  z.strictObject({
    result: z.strictObject({ text: z.string(), usage: usage.optional() }),
  }),
  z.strictObject({
    error: z.enum([
      "INVALID_OUTPUT",
      "PROVIDER_ERROR",
      "PROVIDER_NOT_READY",
      "RATE_LIMITED",
    ]),
  }),
]);
/** Executes one job in an owned POSIX process group and cleans its private scratch directory. */
export async function isolatedTurn(
  home: string,
  job: z.infer<typeof jobSchema>,
  ctx: ExecutionContext,
  worker = new URL("./codex-worker.js", import.meta.url),
) {
  const dir = await mkdtemp(join(tmpdir(), "ai-gateway-turn-"));
  try {
    checkExecution(ctx);
    const child = fork(worker, [], {
      cwd: dir,
      env: { CODEX_HOME: home, HOME: dir, TMPDIR: dir, PATH: process.env.PATH },
      detached: true,
      execArgv: ["--max-old-space-size=96"],
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    });
    let message: unknown;
    const terminate = () => {
      if (child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch (err) {
          if (!(err instanceof Error && "code" in err && err.code === "ESRCH"))
            throw err;
        }
      }
    };
    const code = await new Promise<number | null>((resolve, reject) => {
      child.once("error", reject);
      child.once("message", (value) => {
        message = value;
      });
      child.once("close", (status) => {
        ctx.signal.removeEventListener("abort", terminate);
        terminate();
        resolve(status);
      });
      ctx.signal.addEventListener("abort", terminate, { once: true });
      child.send(job, (err) => {
        if (err) terminate();
      });
    });
    checkExecution(ctx);
    if (code !== 0) throw new GatewayError("PROVIDER_ERROR");
    const envelope = response.safeParse(message);
    if (!envelope.success) throw new GatewayError("PROVIDER_ERROR");
    if ("error" in envelope.data) throw new GatewayError(envelope.data.error);
    return envelope.data.result;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
/** Creates an explicitly routed subscription provider. Only the pinned CLI inspects credentials. */
export function codexProvider(
  home: string,
  maxBytes: number,
  run = isolatedTurn,
  maxTokens = 4096,
): Provider {
  if (!isAbsolute(home)) throw new Error("GATEWAY_CODEX_HOME must be absolute");
  const cli = createRequire(import.meta.url).resolve(
    "@openai/codex/bin/codex.js",
  );
  const probe = async () => {
    try {
      const status = await promisify(execFile)(
        process.execPath,
        [cli, "-c", 'cli_auth_credentials_store="file"', "login", "status"],
        {
          env: { CODEX_HOME: home, HOME: home, PATH: process.env.PATH },
          timeout: 3000,
          maxBuffer: 16384,
        },
      );
      return /logged in using chatgpt/i.test(status.stdout + status.stderr);
    } catch {
      return false;
    }
  };
  let pending: Promise<boolean> | undefined;
  return {
    ready: () =>
      (pending ??= probe().finally(() => {
        pending = undefined;
      })),
    text: async ({ prompt, reasoningEffort }, model, ctx) => {
      const { text, usage } = await run(
        home,
        { prompt, reasoningEffort, model, maxBytes, maxTokens },
        ctx,
      );
      return { data: { text }, ...(usage ? { usage } : {}) };
    },
    structured: async ({ prompt, schema, reasoningEffort }, model, ctx) => {
      const { text, usage } = await run(
        home,
        { prompt, schema, reasoningEffort, model, maxBytes, maxTokens },
        ctx,
      );
      try {
        return {
          data: { value: JSON.parse(text) },
          ...(usage ? { usage } : {}),
        };
      } catch {
        throw new GatewayError("INVALID_OUTPUT");
      }
    },
  };
}
