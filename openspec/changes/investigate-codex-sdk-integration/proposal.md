# Proposal

## Why

The gateway needs a supported subscription-backed execution path. Establish what the installed TypeScript client and its runtime can enforce before exposing generation.

## What Changes

Pin the official SDK, inspect its public interfaces and document the credential lifecycle, per-turn configuration, output and process boundaries. Add a credential-free compatibility check.

## Capabilities

### New Capabilities

- `codex-runtime-compatibility` describes the evidence operators need to evaluate the pinned runtime and future upgrades.

### Modified Capabilities

## Impact

Adds an SDK dependency and an architecture decision record. HTTP behavior remains the bootstrap liveness contract.
