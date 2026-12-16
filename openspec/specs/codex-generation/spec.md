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

### Requirement: abort unexpected codex items

The adapter SHALL abort on the first observed item outside reasoning and agent messages, reject incomplete output, and preserve usage and error mapping.

#### Scenario: Tool activity

- **WHEN** an unexpected item starts, updates or completes
- **THEN** the adapter cancels the turn and reports INVALID_OUTPUT without consuming later items

#### Scenario: Normal generation

- **WHEN** the provider completes a message with usage
- **THEN** the adapter validates the final message and enforces the token limit

### Requirement: Generation-only model configuration

The gateway SHALL use a restricted bundled model catalog and concise, server-owned instructions for subscription turns. The loopback smoke test SHALL inspect top-level and incremental tools and allow only request_user_input.

#### Scenario: Model with built-in execution and collaboration tools

- **WHEN** a configured model normally includes execution and delegation capabilities
- **THEN** the gateway omits them from the model-facing request and preserves model identity and reasoning settings
