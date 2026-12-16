## Why

Local clients may already occupy port 8080.

## What Changes

The gateway SHALL listen on GATEWAY_PORT when supplied, default to 8080 when absent and reject values outside decimal 1–65535.

## Capabilities

### Modified Capabilities

- service-liveness

## Impact

Parse a decimal TCP port at startup, retaining the existing bind restrictions and container defaults. Unset the override to roll back.
