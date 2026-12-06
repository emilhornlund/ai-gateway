## Why

Native JSON parsing accepts duplicate keys, making an operator's route or client configuration ambiguous. Structured schemas are currently compiled before their configured byte limit is checked.

## What Changes

Reject duplicate keys in JSON settings and enforce schema byte limits before compilation.

## Capabilities

### Modified Capabilities

- `gateway-routing` rejects ambiguous JSON configuration at startup.
- `validated-generation` enforces schema size before validator construction.

## Impact

Duplicate-key settings fail startup. Oversized schemas receive the documented payload limit error before provider dispatch.
