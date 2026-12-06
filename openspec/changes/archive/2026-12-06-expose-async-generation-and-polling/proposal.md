## Why

Submit once and poll private jobs

## What Changes

Text and structured requests SHALL accept respond-async with a UUID idempotency key and return durable 202 responses and an owner-only polling URL, sanitized errors and no-store caching.

## Capabilities

### Modified Capabilities

- `gateway-http-contract`: Submit once and poll private jobs

## Impact

Gateway implementation, verification and operating contract.
