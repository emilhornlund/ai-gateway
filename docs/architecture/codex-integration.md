# Codex integration

## Compatibility baseline

The project pins the official `@openai/codex-sdk` 0.174.0. Its distributed declarations in `dist/index.d.ts` define the public contract. Its JavaScript implementation launches the matching platform executable with `codex exec`, writes input to stdin and consumes JSON lines from stdout. The lockfile includes the Linux x64 package. Run `pnpm test test/codex-compatibility.test.ts` to exercise local SDK initialization and fresh thread construction without starting inference. [Official SDK guide](https://learn.chatgpt.com/docs/codex-sdk)

## Authentication lifecycle

The operator runs `codex login --device-auth` with the same runtime version, service UID and dedicated CODEX_HOME as the service. Follow the URL and one-time code locally. Check `codex login status` before enabling generation. The runtime manages the credential store and refresh. Use a single private persistent volume for credentials, directory permissions 0700, and a single writer. Keep scratch, logs and session transcripts off persistent credential storage. Reuse the volume across upgrades. To revoke local access, stop accepting work, run `codex logout` in the same environment, then repeat device login if needed. The service must never open the credential file. Missing login degrades readiness without triggering sign-in. [Official authentication guide](https://learn.chatgpt.com/docs/auth)

## Adapter decisions

- Construct the client with an explicit environment allowlist. The installed SDK copies the entire parent environment when env is omitted. Omit apiKey and alternate endpoints. Keep provider billing and model selection under operator control.
- Create a fresh thread and scratch directory per request. ThreadOptions supports workingDirectory, skipGitRepoCheck, model, modelReasoningEffort, read-only sandbox, disabled network access and web search, and approvalPolicy never. Sandbox and approval choices alone allow some tools. Inspect the effective tool inventory inside the worker container before enabling it.
- Pass outputSchema for structured work and validate parsed output independently. Consume runStreamed events. Require a completed message and turn usage. Abort at the first unexpected item, including started and updated items. This limits further work but cannot prevent actions already taken before notification. Map input_tokens and output_tokens when available. Model-specific reasoning support and quota require separate live checks. No typed per-turn output-token limit appears in this version. Use bounded runtime configuration where supported and enforce byte limits independently.
- TurnOptions.signal reaches the spawned process. The SDK calls kill during cleanup but does not expose a process-tree termination handshake. For hard deadlines, isolate SDK execution in an owned process group, terminate it on abort and confirm exit before releasing concurrency. The SDK collects stderr and may embed it in an exception. Map failures without exposing the original error.
- The SDK accepts text and local image input. It has no typed single-image generation result. Keep image generation out of this adapter unless a subsequent investigation establishes a supported output contract.

## Verification status

The compatibility test exercises construction only. CLI help from the pinned runtime independently confirms device login and login status. A subsequent operator smoke verified device login, text and structured inference with `gpt-6.2-sol`, and continued access after restarting the container with its credential volume. Credential renewal and quota limits remain unverified. [Live smoke evidence](../operations/release-verification.md#live-codex-account-smoke) The adapter verification below covers effective tool restrictions, scratch cleanup and process termination.

## Adapter operation

A codex route registers the official adapter. GATEWAY_CODEX_HOME selects a dedicated absolute path, default /var/lib/ai-gateway/codex. Run the pinned CLI as the service user with that same CODEX_HOME, using `pnpm exec codex login --device-auth`, `pnpm exec codex login status` and `pnpm exec codex logout`. Never place a personal Codex configuration or other applications' credentials there. Readiness accepts ChatGPT login status only. The gateway launches an ephemeral CLI execution through the SDK with user configuration and exec rules ignored. It creates private temporary storage per turn and runs the SDK worker in a dedicated Linux process group.

For an operator-controlled live smoke test, configure a text route with an available account model and provision a client allowed text access. Confirm readiness locally, then POST a non-sensitive prompt to the text route with that client's token. Repeat with a closed object schema on a structured route and verify the returned value. Check that the credential store survives a service restart. Log out and confirm readiness becomes unavailable for required routes.

The compiled adapter's effective tool inventory was exercised against a loopback Responses fixture in a non-root, read-only, network-isolated Linux container. The check rejects every model-facing tool except the non-executing request_user_input function. The fixture supplied no credentials and performed no inference. Container tests separately verified missing login status, SDK option mapping and cancellation of a worker with a live child. The built-in OpenAI provider rejects custom retry settings under its reserved provider ID. Gateway admission never retries a turn; the runtime retains its own transport retry policy.

## Restricting built-in tools

Run `pnpm build` after installing the pinned CLI. The build derives a local
`model_catalog_json` from `codex debug models --bundled` and writes the
server-owned `model_instructions_file` alongside it. This keeps the coding
assistant defaults out of generation and disables model-specific tool modes,
shell, REPL and delegation. New models require a compatible bundled catalog.
Never supply these paths through client input. Roll back the complete image
if the pinned CLI or catalog is incompatible.

Run `node scripts/check-codex-tools.mjs` after building. The loopback fixture
inspects top-level and incremental tool declarations, including nested namespaces.
Only the non-executing request_user_input function is tolerated. The stream
guard separately aborts any reported tool item. Repeat this check on CLI upgrades.
