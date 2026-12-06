# gateway-routing Specification

## Purpose

Give each operation a single configured provider and report local readiness without upstream generation calls.

## Requirements

### Requirement: Explicit routes

The registry SHALL select only the configured provider and model for an operation and reject invalid configuration at startup.

#### Scenario: Operation is unconfigured

- **WHEN** an authorized client requests an unconfigured operation
- **THEN** the gateway reports CAPABILITY_UNAVAILABLE without calling another provider.

#### Scenario: Required provider lacks local credentials

- **WHEN** a configured required route fails its local readiness check
- **THEN** readiness returns HTTP 503 while liveness continues to return HTTP 200.

#### Scenario: Production configuration requests a fake provider

- **WHEN** the service parses that configuration
- **THEN** startup fails.

### Requirement: Unambiguous configuration objects

Startup SHALL reject repeated property names in each JSON configuration object, including equivalent escaped spellings, before any provider can be used.

#### Scenario: Conflicting provider assignments

- **WHEN** a configured capability contains two provider keys or the routing table repeats a capability
- **THEN** startup fails with a sanitized configuration error.
