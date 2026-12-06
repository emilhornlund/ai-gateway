## Why

Generation must have a bounded, authenticated execution path before provider adapters can accept traffic.

## What Changes

Provision scoped client tokens, enforce payload budgets, bound admission and cancel queued or active work on disconnect, expiry or shutdown. Log only allowlisted metadata.

## Capabilities

### New Capabilities

- `generation-admission` controls authenticated access, execution limits and cancellation.

### Modified Capabilities

## Impact

Extends gateway configuration and private request handling. Generation remains disabled until later changes implement its contracts.
