# codex-generation Specification

## Purpose

Provide isolated single-turn Codex text and structured generation using official ChatGPT authentication.

## Requirements

### Requirement: Subscription-backed SDK generation

The provider SHALL use the official SDK, runtime-managed credentials, separate threads and scratch directories, server-controlled options and bounded cancellation.

#### Scenario: Configured text or structured turn

- **WHEN** a caller uses a configured and locally ready Codex route
- **THEN** the adapter supplies the selected model, supported reasoning, optional output schema and a fresh isolated context, and returns validated output and available usage.

#### Scenario: Missing authentication or quota

- **WHEN** login is absent or the runtime reports a usage limit
- **THEN** generation fails with PROVIDER_NOT_READY or RATE_LIMITED and never switches providers.

#### Scenario: Cancelled turn

- **WHEN** a running turn reaches its deadline or its client disconnects
- **THEN** the worker and owned subprocesses terminate before the gateway releases the slot and removes scratch files.
