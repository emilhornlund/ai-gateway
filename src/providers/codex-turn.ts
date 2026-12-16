import {
  Codex,
  type CodexOptions,
  type ThreadOptions,
  type TurnOptions,
  type RunStreamedResult,
  type Usage,
} from "@openai/codex-sdk";
import { z } from "zod";
import { fileURLToPath } from "node:url";
import { GatewayError, reasoning } from "../contracts.js";
export const jobSchema = z.strictObject({
  prompt: z.string(),
  model: z.string(),
  reasoningEffort: reasoning.optional(),
  schema: z.record(z.string(), z.unknown()).optional(),
  maxBytes: z.int().positive(),
  maxTokens: z.int().positive().optional(),
});
type Start = (options: CodexOptions) => {
  startThread(options: ThreadOptions): {
    runStreamed(
      prompt: string,
      options: TurnOptions,
    ): Promise<RunStreamedResult>;
  };
};
export function codexError(error: unknown): GatewayError {
  if (error instanceof GatewayError) return error;
  const message = error instanceof Error ? error.message : "";
  if (/usage.limit|rate.limit|quota|\b429\b/i.test(message))
    return new GatewayError("RATE_LIMITED");
  if (/not logged in|authentication|unauthorized|\b401\b/i.test(message))
    return new GatewayError("PROVIDER_NOT_READY");
  return new GatewayError("PROVIDER_ERROR");
}
/** Runs one fresh SDK thread inside an isolated worker with no inherited application secrets. */
export async function runTurn(
  job: z.infer<typeof jobSchema>,
  scratch: string,
  home: string,
  signal: AbortSignal,
  start: Start = (options) => new Codex(options),
) {
  const sdk = start({
    codexPathOverride: fileURLToPath(
      new URL("../../scripts/codex-exec.mjs", import.meta.url),
    ),
    env: {
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      HOME: scratch,
      TMPDIR: scratch,
      CODEX_HOME: home,
    },
    config: {
      forced_login_method: "chatgpt",
      model_catalog_json: fileURLToPath(
        new URL("../models.json", import.meta.url),
      ),
      model_instructions_file: fileURLToPath(
        new URL("../instructions.md", import.meta.url),
      ),
      log_dir: scratch,
      sqlite_home: scratch,
      history: { persistence: "none" },
      cli_auth_credentials_store: "file",
      model_provider: "openai",
      web_search: "disabled",
      project_doc_max_bytes: 0,
      features: {
        shell_tool: false,
        sleep_tool: false,
        apps: false,
        browser_use: false,
        computer_use: false,
        hooks: false,
        unified_exec: false,
        tool_suggest: false,
        code_mode: false,
        code_mode_only: false,
        goals: false,
        view_image: false,
        image_generation: false,
        multi_agent: false,
        multi_agent_v2: false,
        plugins: false,
        shell_snapshot: false,
        skill_mcp_dependency_install: false,
      },
      skills: { bundled: { enabled: false } },
      apps: { _default: { enabled: false } },
      analytics: { enabled: false },
    },
  });
  try {
    const thread = sdk.startThread({
      workingDirectory: scratch,
      skipGitRepoCheck: true,
      sandboxMode: "read-only",
      approvalPolicy: "never",
      networkAccessEnabled: false,
      webSearchMode: "disabled",
      model: job.model,
      ...(job.reasoningEffort
        ? { modelReasoningEffort: job.reasoningEffort }
        : {}),
    });
    const stop = new AbortController();
    const { events } = await thread.runStreamed(job.prompt, {
      signal: AbortSignal.any([signal, stop.signal]),
      ...(job.schema ? { outputSchema: job.schema } : {}),
    });
    let text = "";
    let usage: Usage | undefined;
    for await (const event of events) {
      if (event.type === "turn.failed") throw new Error(event.error.message);
      if (event.type === "error") throw new Error(event.message);
      if (event.type === "turn.completed") usage = event.usage;
      if ("item" in event) {
        const { item } = event;
        if (item.type !== "agent_message" && item.type !== "reasoning") {
          stop.abort();
          throw new GatewayError("INVALID_OUTPUT");
        }
        if (event.type === "item.completed" && item.type === "agent_message")
          text = item.text;
      }
    }
    if (
      !usage ||
      (job.maxTokens !== undefined && usage.output_tokens > job.maxTokens) ||
      !text.trim() ||
      Buffer.byteLength(text) > job.maxBytes
    )
      throw new GatewayError("INVALID_OUTPUT");
    return {
      text,
      usage: {
        inputTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
      },
    };
  } catch (error) {
    throw codexError(error);
  }
}
