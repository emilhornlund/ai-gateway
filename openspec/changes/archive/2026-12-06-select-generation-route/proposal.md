## Why

Text and structured clients currently need a configuration change and restart to switch models.

## What Changes

Allow multiple server-approved routes per text or structured operation. Advertise the choices and accept an exact route selector and an optional per-route reasoning effort in requests.

## Capabilities

### Modified Capabilities

- `gateway-routing`: choose one allowed provider and model at request time.

## Impact

Configuration parsing, adapter initialization, readiness, discovery, generation, OpenAPI and operator documentation.
