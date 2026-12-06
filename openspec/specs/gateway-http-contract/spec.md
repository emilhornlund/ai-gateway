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
- **THEN** it describes all six v1 routes and their request and response schemas.
