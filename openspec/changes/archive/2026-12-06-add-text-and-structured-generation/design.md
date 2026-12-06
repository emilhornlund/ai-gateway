## Context

Admission, authentication and routes exist. Generation currently returns unavailable.

## Goals / Non-Goals

Validate caller-owned schemas and data independently of provider behavior. Domain examples belong in tests.

## Decisions

Admit a bounded structural subset of JSON Schema before compiling a validator. Accept only closed objects with required properties, arrays and primitive types. Bound traversal depth and node counts and reject references, patterns and compositional keywords. Enforce response byte budgets before serializing to clients. Use a single explicit model per operation.

## Risks / Trade-offs

A narrower subset improves predictable validation cost and upstream compatibility. Reject unsupported fields explicitly. Keep failed, incomplete or refused provider turns outside successful result envelopes.
