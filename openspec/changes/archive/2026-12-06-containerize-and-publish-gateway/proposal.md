## Why

The gateway needs a reproducible Linux container with a private-network deployment contract.

## What Changes

Add a multi-stage production image, health check, non-root deployment example, restricted local smoke and a least-privilege GHCR workflow.

## Capabilities

### New Capabilities

- `container-delivery` specifies image construction, private operation and release publication.

### Modified Capabilities

## Impact

Adds Docker, CI and operational files without publishing or deploying the service.
