# AI Gateway

A lightweight, self-hosted, provider-independent AI gateway for text generation, structured outputs and image generation.

AI Gateway is a private, self-hosted proof of concept for experimenting with AI provider integrations through a lightweight Node.js REST service.

Its primary objective is to use the official Codex SDK with ChatGPT account authentication, without requiring an OpenAI API key.

The project is intended exclusively for personal experimentation on the operator's own infrastructure.

**Status: Planning / not yet implemented.** The files in this repository describe the intended first release. No generation endpoint, provider integration, container image or live authentication flow is available until implemented and verified.

## Planned capabilities

- Text and JSON Schema-constrained structured generation.
- Image generation through an explicitly configured supported provider.
- Provider-independent HTTP contracts and capability discovery.
- Per-application authentication, bounded execution, cancellation, structured logging and normalized errors.
- Docker deployment on a private network, with GHCR image publication via GitHub Actions.

## Architecture

```mermaid
flowchart LR
  U[Operator] --> G[AI Gateway]
  G --> C[Codex SDK: primary]
  G --> O[OpenAI API: optional]
```

The gateway is responsible for provider integration, authentication, request validation, execution controls, structured output validation and normalized error handling.

### Provider strategy

| Provider | Intended role | Status |
| --- | --- | --- |
| Codex SDK | Primary provider using ChatGPT account authentication | Planned |
| OpenAI API | Optional provider for text, structured outputs and image generation | Planned |
| Fake provider | Deterministic local and CI tests | Planned, test-only |
| Ollama / other providers | Future extensions | Out of scope for first release |

The Codex SDK is the primary integration and the central motivation for the project.

Authentication is handled through the official Codex runtime using supported ChatGPT sign-in mechanisms. Credentials are persisted securely across Docker container restarts and upgrades.

The standard OpenAI API provider is optional and requires explicit configuration. No automatic fallback or hidden API billing is permitted.

## Planned technology stack

Node.js LTS · TypeScript · Fastify · Zod · pnpm · Pino · Vitest · OpenAPI · OpenSpec · Docker · GitHub Actions

## Planned API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/generate/text` | Generate text |
| `POST` | `/api/v1/generate/structured` | Generate validated JSON |
| `POST` | `/api/v1/generate/image` | Generate an image |
| `GET` | `/api/v1/capabilities` | Discover available client-authorized capabilities |
| `GET` | `/api/v1/health` | Liveness |
| `GET` | `/api/v1/ready` | Readiness |

Generation and capability requests will require an internal service token. The final API contract, supported options and examples will be documented during implementation.

## Development

This repository is initially a documentation-only scaffold. Follow the [implementation plan](docs/planning/ai-gateway-implementation-plan.md) and [agent instructions](AGENTS.md) to initialize the project and implement it change by change using OpenSpec.

The bootstrap change will establish supported runtime versions and the following scripts:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

These commands are planned and will not run until the project has been bootstrapped. Default tests must not require live AI credentials or incur API charges.

## Deployment target

| Property | Planned value |
| --- | --- |
| Repository | `emilhornlund/ai-gateway` |
| Container image | `ghcr.io/emilhornlund/ai-gateway` |
| Container name | `ai-gateway` |
| Internal URL | `http://ai-gateway:8080` |
| Network | `core-network` (external Docker network) |
| Infrastructure configuration | `infra/ai-gateway/` in the separate infrastructure repository |

The gateway is intended for backend-to-backend calls on the operator's private Docker network. It will not publish a host port or require a public domain/reverse proxy. Credentials must be supplied at runtime and never committed. Deployment configuration, health checks, upgrades and recovery instructions will be added to the operations documentation.

## Documentation

- [Initial implementation plan](docs/planning/ai-gateway-implementation-plan.md) — proposed scope, architecture, OpenSpec changes and acceptance criteria.
- [Agent instructions](AGENTS.md) — development standards, security requirements and commit/archive workflow.

Permanent architecture, API and operations guides will be added as their corresponding changes are implemented. The temporary initial plan may be removed after completion, with decisions retained in the permanent documentation and OpenSpec archive; update this README at that point.

## Scope

AI Gateway is a private, single-user proof of concept for experimenting with official AI provider SDKs.

It runs on the operator's own infrastructure and is intended exclusively for personal use.

The project does not provide public access, multi-user functionality, subscription sharing or integrations with other applications.
