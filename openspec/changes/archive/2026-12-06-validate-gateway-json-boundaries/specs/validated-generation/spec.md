## ADDED Requirements

### Requirement: Check schema bytes before compilation

The service SHALL reject structured schemas exceeding the configured byte budget before constructing a validator or invoking the provider.

#### Scenario: Oversized schema with unsupported keywords

- **WHEN** a structured request contains a schema larger than the configured maximum
- **THEN** the gateway returns PAYLOAD_TOO_LARGE before schema compilation and generation.
