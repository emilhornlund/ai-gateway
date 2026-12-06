## Why

Recoverable shared scheduling

## What Changes

The scheduler SHALL preserve accepted FIFO order and share slots across synchronous and durable work, rechecking route, permissions and deadlines before invocation and never replaying an uncertain call.

## Capabilities

### Modified Capabilities

- `durable-generation-jobs`: Recoverable shared scheduling

## Impact

Gateway implementation, verification and operating contract.
