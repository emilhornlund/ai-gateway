# Design

## Context

The repository contains project documentation and an initialized spec-driven workflow. It has no application source, dependency graph or public route to migrate.

## Goals / Non-Goals

Provide a repeatable local development and CI build. Provider routing, readiness and authentication belong to later changes.

## Decisions

- Export an application factory and bind a socket only from the executable entry point. This lets Vitest exercise the real Fastify route using injection and close each instance independently.
- Compile strict ESM TypeScript for production. Pin Node and pnpm so CI and local builds resolve dependencies from the same lockfile.
- Keep the health response constant. A dependency probe could incur provider charges or cause restarts during an upstream outage.

## Risks / Trade-offs

- Secret-bearing local files can enter build contexts independently of Git tracking. Maintain both Git and Docker exclusions and verify them against representative credential filenames.
- A successful health probe establishes HTTP liveness only. Document this property alongside the endpoint.
