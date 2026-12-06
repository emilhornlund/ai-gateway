## Context

The service currently exposes only liveness. The installed Codex SDK has its own execution and result types.

## Goals / Non-Goals

Keep SDK types out of HTTP contracts. Introduce injectable local dependencies so tests need no provider credentials.

## Decisions

Use Zod strict objects for configuration and payloads, and derive JSON Schemas for Fastify and OpenAPI. Keep normalized error codes in one table. Resolve routes once at startup and keep client inputs independent of provider identity. Deny production generation and discovery by default until authentication is configured.

## Risks / Trade-offs

Schema conversion can diverge from runtime validation. Exercise malformed input through Fastify injection and compare the emitted paths and response shapes.
