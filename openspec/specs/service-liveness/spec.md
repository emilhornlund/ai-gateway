# service-liveness Specification

## Purpose

Allow local operators and container probes to check whether the gateway HTTP process responds independently of provider availability.

## Requirements

### Requirement: Process liveness probe

The service SHALL answer an unauthenticated GET to /api/v1/health with HTTP 200 and a JSON object containing status equal to "ok", without contacting a provider.

#### Scenario: Probe without provider credentials

- **WHEN** a local probe requests /api/v1/health from a running gateway with no provider credentials
- **THEN** the gateway returns HTTP 200 and {"status":"ok"} without making any upstream request.

### Requirement: Local environment file

The local pnpm start command SHALL load the optional project-root .env before startup configuration is read, with existing process environment variables taking precedence.

#### Scenario: Configured client

- **WHEN** .env defines a valid GATEWAY_CLIENTS entry and routes are empty
- **THEN** its bearer token authenticates a capabilities request and the response contains an empty capabilities list.

#### Scenario: No file

- **WHEN** the local gateway starts without .env or configured clients
- **THEN** health is available and private endpoints deny access.

### Requirement: configure listener port

The gateway SHALL listen on GATEWAY_PORT when supplied, default to 8080 when absent and reject values outside decimal 1–65535.

#### Scenario: Local override

- **WHEN** GATEWAY_PORT is 8081
- **THEN** the health probe responds on 8081

#### Scenario: Invalid port

- **WHEN** GATEWAY_PORT is zero or malformed
- **THEN** startup fails without echoing the supplied value
