## ADDED Requirements

### Requirement: Native TLS trust in the production image

The production image SHALL contain a public CA bundle readable by its non-root runtime user at /etc/ssl/certs/ca-certificates.crt, populated from the pinned Node runtime's public roots.

#### Scenario: Offline smoke checks native trust

- **WHEN** the production container runs without external networking or credentials
- **THEN** the runtime user can read the complete bundled public roots from the standard system path.
