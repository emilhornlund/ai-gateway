## Why

Operators currently need to combine two Compose files to enable jobs.

## What Changes

Ship one Compose file and document both execution modes and migration.

## Capabilities

### Modified Capabilities

- `container-delivery`: Mount the private jobs volume in the base example and opt in via runtime configuration.

## Impact

Compose and operator examples change. HTTP and storage behavior stay compatible.
