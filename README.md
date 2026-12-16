[![Check on main](https://github.com/emilhornlund/ai-gateway/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/emilhornlund/ai-gateway/actions/workflows/check.yml?query=branch%3Amain)
[![Latest release](https://img.shields.io/github/v/release/emilhornlund/ai-gateway?display_name=tag&color=0969da)](https://github.com/emilhornlund/ai-gateway/releases/latest)
[![Node.js 24.23.0](https://img.shields.io/badge/Node.js-24.23.0-339933?logo=node.js&logoColor=white)](#run-locally)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

# AI Gateway

A private, single-operator HTTP service for text, JSON Schema-constrained results and single images. The primary provider is the official Codex SDK using runtime-managed ChatGPT authentication. An independently configured OpenAI API provider supports text, structured results and images with explicit billing approval. The service never falls back between them.

## Run locally

Use Node.js 24.23.0 and pnpm 12.26.0. With no settings, the gateway listens on loopback, exposes its local health probes and denies access to private operations.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Local startup reads the repository’s `.env` automatically. If you already have one, run `pnpm start` and use the token from your `GATEWAY_CLIENTS` entry for private requests. Restart after editing the file. Exported shell variables take precedence.

From another terminal, run `curl --fail http://127.0.0.1:8080/api/v1/health`. To enable generation, provision a client, select server-side capability routes, and complete the appropriate provider authentication. Local readiness checks do not submit inference requests.

## Operations

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/v1/health | Process liveness |
| GET | /api/v1/ready | Required providers' local readiness |
| GET | /api/v1/capabilities | Authorized configured operations, models and options |
| POST | /api/v1/generate/text | Generate text synchronously or submit a background job |
| POST | /api/v1/generate/structured | Generate independently validated JSON synchronously or as a background job |
| POST | /api/v1/generate/image | Generate one verified image synchronously |
| GET | /api/v1/jobs/{id} | Poll a background job for its status, result or error |

Health and readiness are anonymous. All other routes require a client bearer token. See [background generation](#background-generation) for setup and polling.

The service targets a private Docker network on Linux amd64. Use the deployment example without host ports. Live provider access, publication and deployment require operator action.

- [API examples and errors](docs/api/README.md) and [generated OpenAPI](docs/api/openapi.json)
- [Configuration and client provisioning](docs/operations/configuration.md)
- [Architecture](docs/architecture/overview.md), [Codex authentication and isolation](docs/architecture/codex-integration.md) and [security model](docs/architecture/security.md)
- [Private deployment and rollback](docs/operations/deployment.md) and [troubleshooting](docs/operations/troubleshooting.md)
- [Release verification evidence](docs/operations/release-verification.md)

## Development

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm openapi
pnpm openapi:check
pnpm exec openspec validate --all --strict
```

Tests use fixtures, temporary directories and loopback sockets. Generation tests do not require accounts, API keys or paid calls. The project keeps durable behavioral requirements under [OpenSpec](openspec/specs/) and follows the [repository instructions](AGENTS.md).

## Background generation

To enable async text and structured jobs locally, set `GATEWAY_JOBS_DIR` in your `.env` to an absolute private directory outside the checkout and restart. A client submits once, keeps the returned polling URL, and retrieves the result within one hour of completion. [Async API and retry contract](docs/api/README.md#async-generation) · [Storage, recovery and Compose setup](docs/operations/deployment.md#durable-jobs)
