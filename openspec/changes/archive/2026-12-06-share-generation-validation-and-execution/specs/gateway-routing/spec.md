## ADDED Requirements

### Requirement: Shared generation preparation and execution

Both execution modes SHALL use the same validated request, route, schema, deadline and provider result checks and an authenticated client identity.

#### Scenario: Shared generation preparation and execution

- **WHEN** a validated synchronous request runs through shared preparation
- **THEN** the provider is called once and the response and cancellation contract are preserved.
