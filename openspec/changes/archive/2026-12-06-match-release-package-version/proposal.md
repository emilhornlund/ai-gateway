## Why

A manual dispatch can currently label a tested commit with a version different from its root package manifest.

## What Changes

Validate the requested stable tag against the checked-out manifest before registry login.

## Capabilities

### Modified Capabilities

- `container-delivery`: bind the release tag to the package version.

## Impact

Manual release preparation, publication preflight, tests and release instructions.
