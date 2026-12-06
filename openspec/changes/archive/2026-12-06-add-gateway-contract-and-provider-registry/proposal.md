## Why

Future providers need one stable HTTP contract and explicit server-side routing. A shared registry lets readiness and discovery use the same source of truth as execution.

## What Changes

Add typed request/result schemas, normalized errors, a capability registry, validated routing configuration, injected test providers and generated OpenAPI. Expose a closed generation surface pending execution controls.

## Capabilities

### New Capabilities

- `gateway-routing` governs capability discovery, readiness and deterministic provider selection.
- `gateway-http-contract` defines versioned routes, input validation and error envelopes.

### Modified Capabilities

## Impact

Extends the Fastify factory and adds Zod-based contract generation. Provider SDK types remain confined to adapters.
