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

### Requirement: Select an allowed generation route

Text and structured operations SHALL support a single configured route or a nonempty list of distinct provider/model pairs and advertise each authorized choice with its reasoning efforts. When multiple choices exist the request SHALL name the exact configured pair. A request SHALL execute only its selected route.

#### Scenario: Explicit request with effort

- **WHEN** a caller supplies a configured pair and an allowed reasoning effort
- **THEN** the gateway sends that model and effort to the selected provider.

#### Scenario: Invalid or ambiguous request

- **WHEN** the selection is incomplete, unknown or ambiguous, or the effort is disallowed by the selected route
- **THEN** the gateway returns INVALID_REQUEST before calling a provider.

#### Scenario: Existing configuration

- **WHEN** an operation has one route and the request omits selection
- **THEN** that route handles the request.

#### Scenario: Selected provider unavailable

- **WHEN** the selected provider fails readiness
- **THEN** generation fails without trying another configured route.

### Requirement: Shared generation preparation and execution

Both execution modes SHALL use the same validated request, route, schema, deadline and provider result checks and an authenticated client identity.

#### Scenario: Shared generation preparation and execution

- **WHEN** a validated synchronous request runs through shared preparation
- **THEN** the provider is called once and the response and cancellation contract are preserved.
