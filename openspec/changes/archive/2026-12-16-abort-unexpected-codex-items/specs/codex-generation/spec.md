## ADDED Requirements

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
