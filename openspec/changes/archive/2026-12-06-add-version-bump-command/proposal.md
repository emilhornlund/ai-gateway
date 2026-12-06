## Why

Operators currently edit and commit the package version by hand before dispatching Release.

## What Changes

Add a local pnpm command for creating a stable version-bump commit.

## Capabilities

### Modified Capabilities

- `container-delivery`: support local release preparation.

## Impact

Package scripts, operator runbook and local Git operations.
