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

Live authentication, refresh across a real upgrade, model access, upstream quota, paid inference, registry publication and production deployment remain unverified. Codex exposes token usage after completion; the SDK provides no hard upstream per-turn output-token setting. Its built-in provider also owns transport retry behavior. The gateway rejects over-budget results and never resubmits a generation call. Local readiness cannot establish account quota or paid API access.
