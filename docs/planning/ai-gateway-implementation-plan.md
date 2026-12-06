# AI Gateway — Initial Implementation Plan

**Repository:** `emilhornlund/ai-gateway`  
**Status:** Proposed; no implementation assumed  
**Target:** Initial proof-of-concept release for a private, single-operator Docker environment

## 1. Objective

Build a lightweight, self-hosted Node.js service for personal experimentation with AI provider integrations, running in Docker on the operator's NUC.

The primary objective is to integrate the official Codex SDK using the operator's existing ChatGPT account through the supported authentication flow, without requiring an OpenAI API key.

The project is a private, single-user proof of concept intended exclusively for the operator's own experiments. It will not serve external users or integrate with other applications.

Maintain a provider-independent architecture to support additional AI providers in the future. The standard OpenAI API provider is an optional, explicitly configured alternative and must never activate silently or incur charges without operator configuration.

### Goals

- Provide text, JSON Schema-constrained structured output and image generation through a small, versioned HTTP contract.
- Centralize provider selection, configuration, credentials, security, limits, logging and error handling.
- Allow the operator to experiment with supported AI capabilities through a consistent, documented interface.
- Support unattended service restarts and safe, observable failures, without unattended login or billing decisions.
- Publish reproducible container images to GHCR for deployment using Portainer and the separate `infra` repository.

### Non-goals for the first release

Public AI proxy, multi-user authentication, frontend or admin dashboard, arbitrary agent execution, generic chat sessions, streaming HTTP responses, tools/plugins/MCP exposed to callers, web search, persistent job queues, Redis, database, distributed workers, SDK client package, OpenAI API compatibility, and local-model providers. These are future changes, not incomplete acceptance criteria. No changes to external repositories or infrastructure are made from this repository.

## 2. Codex SDK integration

The official Codex SDK is the primary integration and a mandatory deliverable of the initial implementation.

The implementation must use the official @openai/codex-sdk package and supported Codex authentication mechanisms.

The integration must support:

- ChatGPT account authentication through the documented headless login flow.
- Persistent authentication across Docker container restarts and upgrades.
- Credential refresh managed by the official Codex runtime.
- Text generation experiments.
- Structured JSON output using the SDK's supported output schema functionality.
- Supported model and reasoning configuration.
- Independent execution contexts.
- Cancellation, execution deadlines and process cleanup.
- Normalized authentication, usage-limit and execution errors.
- Provider readiness and capability reporting.

Investigate the installed SDK version and official documentation to establish its technical capabilities and limitations.

Do not substitute the standard OpenAI API for the Codex integration.

Use deterministic SDK mocks for automated tests. Document the manual login and live smoke-test procedures for the operator.

Use only supported authentication and SDK interfaces. Do not extract or replay authentication tokens, impersonate clients, reverse engineer private APIs or circumvent usage limits.

### References

- [Codex SDK](https://learn.chatgpt.com/docs/codex-sdk)
- [Codex authentication](https://learn.chatgpt.com/docs/auth)
- [Official Codex source](https://github.com/openai/codex)
- [OpenAI API documentation](https://developers.openai.com/api/docs/)
- [OpenSpec](https://github.com/Fission-AI/OpenSpec)

## 3. Architecture and technical decisions

```mermaid
flowchart TD
  U[Operator / Local experiments] --> G[AI Gateway REST API]
  G --> A[Authentication and validation]
  A --> S[Generation service: limits and cancellation]
  S --> R[Provider registry and capability routing]
  R --> C[Codex SDK provider: primary]
  R --> O[OpenAI API provider: optional]
  R --> T[Fake provider: tests only]
```

### Stack

| Area | Decision |
| --- | --- |
| Runtime | Supported Node.js LTS, TypeScript strict mode, ESM |
| Package management | pnpm, pinned version and committed lockfile |
| HTTP | Fastify, schema validation with Zod, generated OpenAPI |
| Provider integrations | Official `@openai/codex-sdk` as the primary provider; official `openai` SDK as an optional alternative |
| Logging | Fastify/Pino structured JSON |
| Tests | Vitest, Fastify injection, deterministic SDK fakes, Docker smoke tests |
| Quality | ESLint, Prettier, type checking, build, tests and OpenSpec validation |
| Delivery | Multi-stage Docker build, GitHub Actions, GHCR |
| Storage | No application database; bounded in-memory execution queue only |

Select compatible supported package versions during bootstrap, pin the Node and pnpm versions, commit the lockfile and document the choice. Avoid hard-coding model names that may change; configure supported model identifiers and explicit capability mappings on the server.

### Suggested structure

```text
src/
  app.ts                    # application factory; injectable dependencies
  main.ts                   # startup, signals, shutdown
  config/                   # validated runtime configuration
  contracts/                # shared HTTP schemas and types
  plugins/                  # auth, request IDs, errors, OpenAPI
  routes/                   # HTTP adapters
  services/                 # generation orchestration and admission control
  providers/                # interfaces, registry, provider implementations
    openai/
    codex/                   # primary Codex SDK provider
  security/                 # authorization and execution policy
  errors/                   # normalized domain errors
  observability/            # metadata and usage logging
  utilities/
tests/
  unit/
  integration/
  fixtures/
docs/
  architecture/
  api/
  operations/
  planning/
openspec/
.github/workflows/
```

Adapt the exact layout where justified; avoid layers that have no responsibility. Route handlers must not call provider SDKs directly. Provider implementations must not depend on Fastify or HTTP status codes. Keep prompts, domain-specific schemas, business rules and generated content persistence outside the gateway. The gateway must remain domain-independent.

### Provider contract

Use small capability-specific interfaces (`TextProvider`, `StructuredProvider`, `ImageProvider`) rather than forcing every provider to implement every operation. Accept validated internal requests and an execution context containing an abort signal, deadline and request ID. Return normalized data, actual provider/model identity and optional usage metadata. Never fabricate missing token counts or costs. Use dependency injection for tests.

Registry and routing must be deterministic and server-configured. Expose only enabled capabilities authorized for the current client. An optional caller-selected model alias, if supported, must be mapped through a server-side allowlist. No caller-supplied URLs, credentials, raw SDK options, shell commands, workspace paths, tool definitions or arbitrary provider selection. A failed provider call never silently falls back to another provider or billing mode.

## 4. HTTP API v1

All generation and capability endpoints require an internal bearer token. Health/readiness endpoints reveal minimal information only and remain on the private network. Use JSON for control requests, UTF-8, consistent status codes and request IDs. Publish actual request/response schemas and examples in OpenAPI and the API guide.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/v1/generate/text` | Generate plain text |
| POST | `/api/v1/generate/structured` | Generate and independently validate a JSON value |
| POST | `/api/v1/generate/image` | Generate a single image using an enabled image provider |
| GET | `/api/v1/capabilities` | Client-authorized operations and supported model aliases/options |
| GET | `/api/v1/health` | Process liveness, independent of upstream providers |
| GET | `/api/v1/ready` | Local readiness for configured required capabilities |

### Request and response design

Example text request (illustrative, finalized by OpenSpec):

```json
{
  "prompt": "Rewrite this recipe in Swedish: ...",
  "reasoningEffort": "low"
}
```

Structured requests add a required `schema` containing a JSON Schema object. Restrict schemas to a documented, provider-compatible subset, validate schema size and complexity before compilation, reject external references and unsafe or unsupported keywords, disable remote resolution and independently validate the parsed output. Use a safe validator configuration without coercion, default insertion or mutation. Reject invalid output instead of returning partial or unchecked data. No arbitrary code execution from schema extensions. Test representative recipe and quiz fixtures without coupling runtime code to those domains.

Image requests contain `prompt` and optional supported size/quality/format options. Generate one image per request. For v1, return bounded base64 image data in the JSON envelope, with a verified MIME type; document size and memory limits. Do not expose upstream signed URLs, write permanent media files or accept remote input image URLs. Clients decode and persist their own assets. If an operation is not enabled, return a documented unsupported-capability error.

Successful JSON responses use a consistent envelope, for example:

```json
{
  "requestId": "generated-request-id",
  "provider": "openai",
  "model": "configured-model-id",
  "data": { "text": "Generated text" },
  "usage": { "inputTokens": 123, "outputTokens": 456 }
}
```

`data` is capability-specific: `{text}`, `{value}` or `{mimeType, base64}`. `usage` and its members are optional when unavailable; document image-specific usage separately. No provider response dumps or internal traces. Reject unknown request fields and unsupported option combinations; do not silently ignore them. Treat prompts and outputs as untrusted data.

Error envelope: `{ "error": { "code": "INVALID_REQUEST", "message": "Safe explanation", "requestId": "..." } }`. Define and test at least the following:

| HTTP | Error code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_REQUEST` | Invalid input, schema or unsupported option |
| 401 | `UNAUTHENTICATED` | Missing/invalid internal token |
| 403 | `FORBIDDEN` | Client not allowed this operation/workflow |
| 413 | `PAYLOAD_TOO_LARGE` | Body or configured payload limit exceeded |
| 422 | `CAPABILITY_UNAVAILABLE` | Requested operation not configured/supported |
| 429 | `RATE_LIMITED` / `QUEUE_FULL` | Local or upstream quota/admission limit |
| 502 | `PROVIDER_ERROR` / `INVALID_OUTPUT` | Failed upstream call or invalid provider output |
| 503 | `PROVIDER_NOT_READY` | Required credentials/configuration unavailable |
| 504 | `DEADLINE_EXCEEDED` | Queue/execution deadline exceeded |
| 500 | `INTERNAL_ERROR` | Unexpected sanitized error |

Include `Retry-After` only when meaningful. Distinguish client authentication failures from provider authentication failures. Provider refusals and incomplete outputs must not be reported as successful structured results; document their safe mapping. Do not expose secrets, stack traces, raw upstream bodies or private reasoning.

## 5. Runtime and security requirements

- Private Docker network only, no published host port, reverse proxy, public DNS or frontend calls. Require per-client tokens anyway; use high-entropy secrets, safe comparison and rotation. Derive client identity from authentication, never an untrusted header. Configure allowed capabilities per client.
- Validate configuration at startup; fail closed on invalid config or ambiguous routing. Supply `.env.example` with placeholders only; use runtime secrets/env injection. No secret values in Git, image layers, tests, logs, OpenAPI or response errors.
- Limit incoming bodies, prompt size, schema size/depth, response bytes, output token budgets, queue length and concurrent work. Suggested starting defaults: one active generation globally, at most eight waiting, a 1 MiB request body cap, 30 seconds queue wait, 180 seconds execution timeout. Make limits configurable and document units, ranges and practical image limits. Test that rejected/expired/cancelled work never consumes a new provider call.
- Implement abort propagation on request disconnect and shutdown; release slots only when actual execution has stopped or isolate/terminate the provider worker. Verify provider cancellation support rather than assuming an HTTP timeout stops an agent. Bound shutdown duration and avoid orphan processes. No automatic retries of ambiguous/non-idempotent generation calls; document retry policy and SDK retry settings.
- Codex execution: use a fresh isolated thread and scratch workspace per request, read-only sandbox, approval policy set to never, no caller-controlled runtime configuration, no repository or host mounts, MCP and unnecessary plugins disabled, minimal environment and protected credentials. Verify effective sandbox restrictions, cancellation and process cleanup inside Docker. Do not grant privileged Docker permissions to make a sandbox work.
- Use non-root Docker runtime, init process, least privileges, drop capabilities where compatible, no Docker socket or host filesystem mounts. Read-only root filesystem where supported, bounded writable scratch space, persistent protected provider credential storage only when required. Never share a credential store between replicas.
- Structured logs: request ID, authenticated client ID, capability, provider/model, elapsed time, queue outcome, result/error code, available token counts. Do not log prompts, outputs, image data, authorization headers, secrets, or upstream error bodies by default. No mandatory external telemetry.
- Liveness must not call paid endpoints or restart the container on upstream quota/auth failures. Readiness reports configured local ability to accept work, not a guarantee of upstream availability. Missing required credentials degrade readiness; absent optional providers do not. No paid probes.

## 6. Implementation sequence (one OpenSpec change per task)

Work in the current branch only. Dependencies are ordered. Each item below is a separate OpenSpec change with its own proposal, design, delta specs and implementation checklist. Use the actual installed OpenSpec workflow; do not assume slash commands are available. Bootstrap the tool first, then execute the change sequence in order. Each completed change gets exactly one implementation commit (including active change artifacts) and one archive commit (including merged specs and archived artifacts). Do not combine unrelated changes. See `AGENTS.md` for the execution rules.

### Change 00 — `bootstrap-project`

Establish package/runtime versions, Fastify application factory, clean TypeScript project, scripts, lint/format configuration, Vitest, `.gitignore`, `.dockerignore`, `.editorconfig`, initial OpenSpec configuration and developer documentation. Implement only a minimal service/liveness skeleton and basic CI checks as needed. Ensure generated build artifacts and credentials cannot be accidentally committed.

**Acceptance:** fresh install with frozen lockfile succeeds; lint, format check, typecheck, unit tests and build pass; a minimal liveness test passes; OpenSpec validates; setup instructions are reproducible. Tool initialization is a prerequisite bootstrap commit if needed before an OpenSpec change can be created; document that exception.

### Change 01 — `investigate-codex-sdk-integration`

Investigate the official Codex SDK and establish the technical foundation for its integration.

Inspect the installed SDK's TypeScript interfaces, supported authentication, structured output, model configuration, reasoning options, usage metadata, cancellation, sandboxing and process lifecycle.

Determine how ChatGPT authentication and persistent credential storage should operate inside the Docker environment.

Use a minimal local proof of concept or credential-free SDK tests where appropriate.

Record technical findings, implementation decisions, supported capabilities and known limitations in `docs/architecture/codex-integration.md`.

The investigation must inform the implementation of the Codex provider and must not replace its implementation.

**Acceptance:** SDK version and technical capabilities are documented; integration architecture and authentication lifecycle are established; implementation decisions are supported by official documentation and installed SDK interfaces; tests and build remain passing.

### Change 02 — `add-gateway-contract-and-provider-registry`

Define runtime config, typed capability contracts, result/error model, provider interfaces, deterministic capability registry, dependency injection and fake provider. Implement the API skeleton and schema-generated OpenAPI. Establish health and local readiness semantics; generation routes may report unavailable until a provider is enabled. Expose fake provider only in test construction.

**Acceptance:** contract tests cover valid and invalid config, deterministic routing, missing capabilities, response/error envelopes and OpenAPI consistency; production cannot enable the fake provider; no SDK dependencies leak into contracts.

### Change 03 — `add-client-authentication-and-execution-controls`

Add per-client bearer authentication and capability authorization; body/prompt/schema/output limits; in-memory bounded queue, concurrency, timeout/cancellation and graceful shutdown. Add request IDs and sanitized structured metadata logging. Apply protections before enabling real providers.

**Acceptance:** unauthorized requests never reach providers; tests cover wrong tokens, disabled permissions, queue saturation, expired queued requests, disconnect, concurrent limits, release on failure, shutdown and redaction. Timeouts cannot leave unbounded active work. No secrets/payloads in logs.

### Change 04 — `add-text-and-structured-generation`

Implement text and structured routes and orchestration. Validate JSON Schema safely (document supported subset), map reasoning/model options, enforce independent output validation and handle refusals, incomplete and malformed outputs. Add deterministic contract fixtures covering representative text generation and structured JSON generation scenarios. Select validation dependency compatible with the supported schema subset and protect against costly schema evaluation.

**Acceptance:** fake-provider integration tests show successful text and recipe/quiz JSON results; invalid schemas/outputs, oversized data, unsupported options and provider failures return expected errors; caller schemas remain in callers; OpenAPI examples match implementation.

### Change 05 — `add-codex-sdk-provider`

Implement the primary AI provider using the official Codex TypeScript SDK and supported ChatGPT authentication.

The provider must integrate with the existing provider registry, configuration, text generation and structured output contracts.

Implement:

- SDK initialization and configuration.
- ChatGPT-backed Codex authentication.
- Persistent credential storage.
- Independent execution contexts.
- Text generation.
- Structured JSON generation.
- Supported model and reasoning options.
- Usage metadata extraction where available.
- Cancellation and execution deadlines.
- Sandbox configuration and process isolation.
- Authentication and provider readiness reporting.
- Normalized provider errors.
- Graceful shutdown and process cleanup.

Document device-code login, credential persistence, refresh ownership, authentication status, logout and reauthentication procedures.

The Codex provider is a mandatory deliverable. Do not replace it with the standard OpenAI API provider or consider the change complete with only an interface, placeholder or fake implementation.

Automated tests must use deterministic SDK mocks without requiring live account credentials. Provide manual smoke-test instructions for the operator to verify live authentication and execution.

**Acceptance:** the actual Codex SDK adapter is implemented and registered; supported text and structured generation contracts are covered by automated tests; authentication failures, usage limits, invalid output, cancellation and missing credentials are handled correctly; process cleanup and container isolation are verified; the provider does not require an OpenAI API key when using supported ChatGPT authentication. Live verification status is documented accurately.

### Change 06 — `add-openai-api-provider`

Implement the official OpenAI SDK adapter for text and structured generation using documented endpoints and supported models. Provider is explicitly enabled/configured with an API key and capability routes; disabled by default. Enforce token limits, cancellation, bounded requests, safe errors, usage extraction and explicit billing mode. Disable or bound SDK retries according to policy; do not add a silent fallback. Add runbook instructions for optional operator-controlled live smoke tests and cost awareness.

**Acceptance:** mocked SDK tests cover request mapping, output/usage extraction, auth/quota/transient failures, refusal/incomplete output, cancellation and disabled/missing credential behavior. CI never requires a live key. Do not claim real inference was verified without a real authorized smoke test.

### Change 07 — `add-image-generation`

Add image capability and standard API adapter using supported model/size/quality/format combinations. Validate output type/size, bound decoded and encoded response memory, return single-image data in the documented envelope and include optional usage metadata. Image generation is opt-in and follows the same authentication/admission/deadline rules. Expose image generation through providers that technically support it. Investigate whether the installed Codex SDK exposes supported image generation capabilities. Document capability limitations accurately.

**Acceptance:** deterministic mocked image tests validate response bytes, MIME, unsupported choices, malformed/oversized provider outputs, provider errors, limits and no persistent files; API guide includes decoding and saving an image example. No paid test by default.

### Change 08 — `containerize-and-publish-gateway`

Create production multi-stage Dockerfile, non-root runtime, init/shutdown support, container health check and local smoke-test configuration. Add GitHub Actions for PR checks, reproducible builds and GHCR publication on approved events (e.g. main and version tags); least-privilege permissions, immutable version/SHA tags and optional latest only for the chosen release channel. Pin actions securely, avoid secrets on untrusted PRs, and document artifact naming. Verify container architecture matches the NUC (assume linux/amd64 until confirmed).

**Acceptance:** local build and Docker smoke tests pass with no live credentials, container runs non-root, liveness/readiness behave correctly, SIGTERM and resource limits work, no secret/build-cache leakage. CI workflow is validated locally where possible; actual registry publication is not performed by the implementation agent unless authorized. Provide a deployable example in this repository; no changes to `infra` or Portainer.

### Change 09 — `document-and-verify-first-release`

Finish README, API/OpenAPI documentation, architecture records, security model, deployment and troubleshooting runbooks. Add Node/TypeScript and curl examples for text, structured JSON and saving images; document client token provisioning/rotation, provider/model config, no-provider state, provider limitations, failure/recovery, rate limits, image payload bounds, data handling and usage metadata. Include an `infra/ai-gateway` deployment example, private `core-network`, GHCR image, resource sizing, no host port, readiness/health and upgrade/rollback. If a credential volume is applicable, document its restrictive permissions and lifecycle; otherwise omit it. Confirm all docs reflect shipped behavior rather than proposed functionality.

**Acceptance:** final suite passes; clean checkout installs/builds/tests; OpenAPI matches actual routes; Docker smoke checks demonstrate supported workflows with deterministic test data; all prior changes archived and all specs validate; no unresolved critical defects; live provider and production deployment verification explicitly reported as done, not done or blocked. Include a release verification summary in `docs/operations/release-verification.md` with commands, outcomes, limitations and manual follow-ups. The Codex SDK provider must be implemented, tested and documented as the primary provider. Missing live account credentials must not prevent implementation or automated verification. Report outstanding manual authentication and live smoke-test steps separately.

## 7. Documentation deliverables

Maintain docs during each change, not only at the end. Suggested final set:

| File | Content |
| --- | --- |
| `README.md` | Purpose, supported capabilities, quickstart, configuration and navigation |
| `AGENTS.md` | Durable repository development rules and OpenSpec workflow |
| `docs/architecture/overview.md` | Boundaries, provider contracts, request lifecycle and decisions |
| `docs/architecture/codex-integration.md` | SDK integration, technical decisions, authentication lifecycle, supported capabilities and limitations |
| `docs/architecture/security.md` | Threat model, isolation, credentials, limits and data handling |
| `docs/api/README.md` | API contract, examples, errors, capability discovery and generated OpenAPI location |
| `docs/operations/configuration.md` | Every supported setting, default, units, validation and secrets handling |
| `docs/operations/deployment.md` | Docker, GHCR, NUC/Portainer and separate infra example |
| `docs/operations/troubleshooting.md` | Health, provider auth, limits, timeout and recovery procedures |
| `docs/operations/release-verification.md` | Actual test evidence and remaining manual verification |

## 8. Final definition of done

- Every change has an implementation commit and archive commit; no unarchived changes belonging to this plan remain.
- All requirements are represented in current OpenSpec specs, implementation and tests. The Codex SDK provider must be fully implemented and covered by automated tests.
- Run all quality checks and a clean frozen-lockfile install, production build and Docker smoke test. Verify auth, provider routing, output validation, queue limits, cancellation, shutdown and redaction across the full service.
- Confirm documentation matches actual configuration, API and container behavior; review Git diff and history for secrets or unrelated changes.
- Record any unavailable test infrastructure, outstanding live provider verification or deployment steps as explicit limitations, not assumed successes.
- Once complete, remove this temporary planning document only after its durable decisions and verification evidence are captured in archived specs and final docs. Include the removal in the final implementation change, then archive that change. If mandatory implementation requirements remain incomplete, retain the planning document and report what remains.
- Leave the current branch clean. Report commit IDs, archived change names, commands/results, enabled capabilities, unresolved items and the exact manual steps needed for first deployment. Do not push, merge, publish, provision external services or deploy without explicit instruction.
