## Context

Fastify route definitions generate the tracked OpenAPI document. The README is the entry point for callers.

## Goals

List every method and path in the README. Keep detailed HTTP semantics in the API guide and storage details in the operator guides.

## Decisions

Check the inventory against regenerated OpenAPI and check permissions, retention and shutdown language against the handlers, scheduler and job store. Preserve dated release evidence as history.

## Risks

Duplicated route tables can drift. Use a single overview table and link to it from the API guide.
