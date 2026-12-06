# codex-runtime-compatibility Specification

## Purpose

Give operators a version-specific account of the execution and authentication boundaries of the official Codex runtime.

## Requirements

### Requirement: Versioned SDK compatibility evidence

The project SHALL document the pinned SDK version, supported authentication and storage, execution controls, structured output, usage, lifecycle and unverified runtime behavior, with a credential-free compatibility check.

#### Scenario: Operator evaluates the pinned dependency

- **WHEN** an operator follows the compatibility guide in a checkout without credentials
- **THEN** the operator can verify the public SDK entry point locally and distinguish verified interfaces from live authentication and container tests.
