# First release verification

Verified on 2026-12-06 using Node.js 24.18.0, pnpm 12.23.0, OpenSpec 2.2.0 and rootless Podman on Linux amd64. Tests used local fixtures, disposable directories, a loopback transport or a network-isolated container. They required no provider credentials.

## Reproduce

| Check | Command | Observed result |
| --- | --- | --- |
| Clean dependency tree | `pnpm install --frozen-lockfile` in a fresh source snapshot | Installed the committed lockfile |
| Static checks | `pnpm lint && pnpm format:check && pnpm typecheck` | All passed, including type checking the Node example |
| Automated suite | `pnpm test` | 19 tests passed across 9 files |
| Production build and contract | `pnpm openapi && pnpm openapi:check` | Build passed, OpenAPI validated, regenerated JSON matched the committed contract byte for byte |
| Docker-format production build | `podman build --format docker --platform linux/amd64 -t ai-gateway:local .` | Multi-stage build passed; final user node, amd64, health-check metadata present |
| Restricted container | `CONTAINER_ENGINE=podman scripts/container-smoke.sh ai-gateway:local` | Health and readiness passed, anonymous discovery denied, development dependencies absent, deterministic text/structured/image checks passed, Codex tool inventory passed, exit status 0 after SIGTERM |
| Deployment example | `GATEWAY_TAG=sha-verification podman-compose -f compose.yaml config` in a copy of the example with an empty .env.runtime | Configuration rendered without deployment |
| Specifications | `pnpm exec openspec validate --all --strict` | Strict validation passed. Preceding archived artifacts matched their implementation commits and their requirement names were present in canonical specifications. |

The same smoke script accepts the Docker engine by default. Local execution used Podman with Docker image format. GitHub-hosted CI, GHCR publication and the operator's NUC were outside this run.

## Coverage by boundary

- HTTP tests cover authenticated discovery, invalid fields, request IDs, permission and byte limits, response envelopes and OpenAPI consistency.
- Execution tests cover FIFO admission with retained slots, queue saturation, expired and cancelled waiters, active deadlines, error release, shutdown, real HTTP disconnect and metadata-only logs.
- Generation tests cover text, recipe and quiz schema fixtures, invalid and oversized output, restricted options and sanitized failures.
- Codex tests exercise the pinned public SDK, thread options, usage, missing credentials, failure mapping and a real disposable process group with a child. Three adapter tests also passed inside a non-root, read-only container. A separate local Responses fixture inspected the actual native runtime's model-facing tool inventory with external networking disabled.
- OpenAI tests exercise the official SDK with an injected transport, explicit billing, missing-key behavior, reasoning, schema, output usage, abort, auth, quota, transient failure, refusal and incomplete responses.
- Image tests decode a real generated fixture, compare returned bytes and reject unsupported options, malformed encoding, truncation, mismatched type and size overrun.

## Operator verification

1. Choose a verified SHA image and deploy the private [Compose example](../../infra/ai-gateway/compose.yaml) with the operator's protected runtime settings. Confirm local health and readiness.
2. Complete device login with the service UID and protected volume. Enable a Codex text and structured route and test each with a non-sensitive prompt. Restart and confirm persistent login. [Codex runbook](../architecture/codex-integration.md)
3. If paid generation is wanted, configure billing, a separate API key, an approved model and explicit routes. Run a small text or image call within the operator's budget and check account usage. [Configuration](configuration.md)

The initial credential-free checks did not exercise a live account. See the subsequent account smoke below for device login and model access. Token refresh across an upgrade, upstream quota limits, paid API inference, registry publication and production deployment remain unverified. Codex exposes token usage after completion; the SDK provides no hard upstream per-turn output-token setting. Its built-in provider also owns transport retry behavior. The gateway rejects over-budget results and never resubmits a generation call. Local readiness cannot establish account quota or paid API access.

## Deadline and isolation audit

The original release plan is preserved in Git at `568879e:docs/planning/ai-gateway-implementation-plan.md`. A follow-up audit found that delayed Node timers could allow expired queue entries to start, expired readiness checks to dispatch a call, or late results to succeed. The gateway now checks the absolute deadline at each transition. Controlled-clock tests verify these cases without relying on timing jitter.

The updated suite passed 23 tests in 10 files. A Docker-format Linux amd64 production image passed the rootless Podman smoke with no external network, no host mounts, a read-only root, dropped capabilities, non-root UID and bounded scratch. In addition to inspecting model-facing tools, the smoke now waits for the real native Codex process to reach a loopback Responses fixture, cancels the owned worker group, verifies that no live group members remain and checks scratch removal. The fixture overrides only the upstream service for the probe. It does not establish live ChatGPT account behavior.

Paid generation still requires an explicit openai route, billing opt-in and a key. The new routing test keeps a paid adapter present while Codex is unready or failing and verifies zero paid calls. The Codex worker receives only its explicit environment allowlist. The production SDK transport does not receive a caller-controlled base URL. Codex token usage is enforceable after completion; remote inference termination and billing after a disconnect cannot be proven from a local process exit.

## Configuration and payload audit

The original ten archived changes were compared with their implementation commits and canonical requirement names. The follow-up configuration review found that JSON.parse silently discarded earlier duplicate fields, allowing ambiguous route definitions. The settings reader now rejects duplicate names within an object, including escaped equivalents, without echoing values. Structured schema byte checks also precede validator construction.

The final fresh source snapshot passed frozen installation, lint, formatting, strict type checking, 25 tests in 11 files, production build, byte-identical OpenAPI regeneration, independent OpenAPI validation and strict OpenSpec validation. Its Docker-format image passed the rootless Podman smoke for authenticated generation, restricted Codex tool inventory and cancellation of an active native process group. Tool inventory evidence applies to the pinned runtime and fixture model. Live authentication and generation were subsequently exercised in the operator smoke below. Remote billing and deployment were outside the audit.

## Live Codex account smoke

On 2026-12-06, the operator completed device login in a local rootless Podman container. The initial slim image lacked the system CA bundle required by the native CLI. The successful smoke used a local image containing the pinned Node runtime’s public roots at `/etc/ssl/certs/ca-certificates.crt`. The production Dockerfile now installs the same bundle.

Both gateway routes selected Codex with `gpt-6.2-sol` from the official runtime catalog. The originally configured fixture model, `gpt-5.3-codex`, was rejected for this live request.

| Check | Before restart | After restart |
| --- | --- | --- |
| Official CLI ChatGPT login status and gateway readiness | Passed | Passed without another device login |
| Text generation through the gateway | Expected text verified | Expected text verified |
| Structured generation through the gateway | Closed-object schema and expected boolean value verified | Same schema and value verified |

The container was restarted with the same protected credential volume. All four successful generation responses identified the Codex provider and `gpt-6.2-sol`. The smoke used the operator’s ChatGPT account; the paid API provider was disabled. This establishes login persistence across the tested restart. Credential renewal and production deployment remain separate checks.

The rebuilt production image passed the offline container smoke, including the CA bundle check as the non-root service user. A separate credential-free HTTPS HEAD probe using that bundle verified the device-login endpoint’s TLS certificate and received HTTP 405 (method not allowed). The rebuild check made no generation calls.
