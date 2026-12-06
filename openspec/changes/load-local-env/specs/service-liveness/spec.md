## ADDED Requirements

### Requirement: Local environment file

The local pnpm start command SHALL load the optional project-root .env before startup configuration is read, with existing process environment variables taking precedence.

#### Scenario: Configured client

- **WHEN** .env defines a valid GATEWAY_CLIENTS entry and routes are empty
- **THEN** its bearer token authenticates a capabilities request and the response contains an empty capabilities list.

#### Scenario: No file

- **WHEN** the local gateway starts without .env or configured clients
- **THEN** health is available and private endpoints deny access.
