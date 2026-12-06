## Why

The slim runtime lacks a system CA bundle. Native Codex device login failed to reach the authentication endpoint even though Node HTTPS could verify it using its embedded roots.

## What Changes

Install the pinned Node runtime's public trust roots at the standard Linux PEM bundle path. Check the bundle in the production smoke test and record the successful local account smoke with its verified model and restart behavior.

## Capabilities

### Modified Capabilities

- `container-delivery` provides native TLS trust to the runtime user.

## Impact

Updates the final image, offline container smoke and operator documentation.
