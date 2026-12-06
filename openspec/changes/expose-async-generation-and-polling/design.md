## Context

Submit once and poll private jobs

## Decisions

Text and structured requests SHALL accept respond-async with a UUID idempotency key and return durable 202 responses and an owner-only polling URL, sanitized errors and no-store caching.

## Verification

the same job retains its place and generates once while unauthorized clients cannot read its state.
