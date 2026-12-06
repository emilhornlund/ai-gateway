# validated-generation Specification

## Purpose

Generate text and typed JSON while independently checking both provider output and client-supplied schemas.

## Requirements

### Requirement: Validated generation

The service SHALL dispatch authorized text and structured requests to their configured adapter, bound output and validate structured values against a restricted schema.

#### Scenario: Valid text or structured result

- **WHEN** the configured provider returns valid data
- **THEN** the gateway returns the operation data, provider, model, request ID and available usage.

#### Scenario: Unsafe or overly complex schema

- **WHEN** a caller supplies unsupported keywords, excessive nesting or external references
- **THEN** the service rejects the request before invoking the provider.

#### Scenario: Invalid provider output

- **WHEN** an adapter returns malformed, oversized or nonconforming data or reports incomplete generation
- **THEN** the service returns a normalized error without disclosing partial output.

### Requirement: Check schema bytes before compilation

The service SHALL reject structured schemas exceeding the configured byte budget before constructing a validator or invoking the provider.

#### Scenario: Oversized schema with unsupported keywords

- **WHEN** a structured request contains a schema larger than the configured maximum
- **THEN** the gateway returns PAYLOAD_TOO_LARGE before schema compilation and generation.
