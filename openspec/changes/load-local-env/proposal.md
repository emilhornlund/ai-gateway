## Why

Local operators populate .env but the package start command ignores it, causing unexpected authentication failures.

## What Changes

Load the optional root .env when starting through pnpm and document restart behavior.

## Capabilities

### Modified Capabilities

- `service-liveness`: local startup configuration.

## Impact

Local package script and README.
