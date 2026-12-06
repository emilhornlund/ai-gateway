# gateway-http-contract Specification

## Purpose

Provide versioned machine-readable contracts for local health, readiness, discovery and generation operations.

## Requirements

### Requirement: Versioned contract

The gateway SHALL generate OpenAPI from its endpoint schemas and provide sanitized generation errors with a request ID.

#### Scenario: Invalid request

- **WHEN** an authorized caller submits an unknown request field
- **THEN** the response uses the documented INVALID_REQUEST envelope and excludes submitted values.

#### Scenario: Generate API description

- **WHEN** the operator generates the OpenAPI document
- **THEN** it describes all seven v1 routes, including owner-only job polling, and their request and response schemas.

### Requirement: Submit once and poll private jobs

Text and structured requests SHALL accept respond-async with a UUID idempotency key and return durable 202 responses and an owner-only polling URL, sanitized errors and no-store caching.

#### Scenario: Submit once and poll private jobs

- **WHEN** a client resends a submission or polls after disconnecting
- **THEN** the same job retains its place and generates once while unauthorized clients cannot read its state.

### Requirement: Discover the documented HTTP surface

The README SHALL list the method and path of every operation in the generated OpenAPI contract. The API guide SHALL describe access to probes, generation, discovery and job polling.

#### Scenario: Locate an accepted job

- **WHEN** a caller uses the README to look up an accepted job
- **THEN** the operations table identifies the polling endpoint and the linked API guide explains ownership and operation permission checks
