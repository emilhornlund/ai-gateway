## Why

Node timer callbacks can run after queued promise continuations. A slot handoff or readiness check could start provider work after expiry, including a billable call.

## What Changes

Check absolute deadlines at queue handoff, provider dispatch and completion. Verify native Codex cancellation against a local fixture in the restricted runtime image.

## Capabilities

### Modified Capabilities

- `generation-admission` enforces deadlines even when the event loop delays timer callbacks.

## Impact

Updates admission, provider dispatch, regression tests and the release audit. Public status codes remain stable.
