## Why

Durable bounded job storage

## What Changes

An opt-in private SQLite store SHALL enforce one owner process, atomic client-scoped deduplication, fifteen-minute queue and one-hour terminal lifetimes, reserved result space and automatic indexed cleanup, vacuum and checkpoint.

## Capabilities

### Modified Capabilities

- `durable-generation-jobs`: Durable bounded job storage

## Impact

Gateway implementation, verification and operating contract.
