## Why

The operator needs an explicitly billable alternative for text and structured output.

## What Changes

Add an official OpenAI Responses adapter, explicit billing opt-in, local readiness and deterministic SDK tests.

## Capabilities

### New Capabilities

- `openai-generation` owns optional API-key-backed text and structured generation.

### Modified Capabilities

## Impact

Extends registry construction and configuration. Default operation and Codex billing stay independent.
