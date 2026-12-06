import {
  Codex,
  type CodexOptions,
  type ThreadOptions,
  type TurnOptions,
  type RunResult as Turn,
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
    run(prompt: string, options: TurnOptions): Promise<Turn>;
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
      log_dir: scratch,
      sqlite_home: scratch,
      history: { persistence: "none" },
      cli_auth_credentials_store: "file",
      model_provider: "openai",
      web_search: "disabled",
      project_doc_max_bytes: 0,
      features: {
        shell_tool: false,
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
    const turn = await thread.run(job.prompt, {
      signal,
      ...(job.schema ? { outputSchema: job.schema } : {}),
    });
    if (
      (job.maxTokens !== undefined &&
        (!turn.usage || turn.usage.output_tokens > job.maxTokens)) ||
      turn.items.some(
        (item) => !["agent_message", "reasoning"].includes(item.type),
      ) ||
      !turn.finalResponse.trim() ||
      Buffer.byteLength(turn.finalResponse) > job.maxBytes
    )
      throw new GatewayError("INVALID_OUTPUT");
    return {
      text: turn.finalResponse,
      ...(turn.usage
        ? {
            usage: {
              inputTokens: turn.usage.input_tokens,
              outputTokens: turn.usage.output_tokens,
            },
          }
        : {}),
    };
  } catch (error) {
    throw codexError(error);
  }
}
