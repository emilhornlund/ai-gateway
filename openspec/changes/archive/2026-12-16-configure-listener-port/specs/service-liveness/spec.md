## ADDED Requirements

### Requirement: configure listener port

The gateway SHALL listen on GATEWAY_PORT when supplied, default to 8080 when absent and reject values outside decimal 1–65535.

#### Scenario: Local override

- **WHEN** GATEWAY_PORT is 8081
- **THEN** the health probe responds on 8081

#### Scenario: Invalid port

- **WHEN** GATEWAY_PORT is zero or malformed
- **THEN** startup fails without echoing the supplied value
