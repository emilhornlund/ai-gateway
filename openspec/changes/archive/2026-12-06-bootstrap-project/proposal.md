# Proposal

## Why

The repository has a release plan but no executable service. A reproducible build and local health probe give each later change a baseline for verification.

## What Changes

- Pin the Node.js runtime and pnpm, commit the lockfile and configure strict TypeScript, lint, formatting, build and test commands.
- Add a Fastify factory, executable entry point and process liveness route with an injection test.
- Document development setup and exclude credentials, local dependencies and build output from Git and Docker contexts.

## Capabilities

### New Capabilities

- `service-liveness` reports whether the HTTP process can answer requests without contacting a provider.

### Modified Capabilities

## Impact

Introduces the first HTTP route and local development toolchain. Provider integration, readiness and generation are scheduled in later changes.
