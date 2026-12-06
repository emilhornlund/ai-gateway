# container-delivery Specification

## Purpose

Deliver a reproducible private-network image and keep CI publication isolated from untrusted changes.

## Requirements

### Requirement: Private non-root deployment

The image SHALL run as non-root with process liveness, graceful termination, bounded writable scratch and runtime-only credentials.

#### Scenario: Restricted local smoke

- **WHEN** a credential-free container starts with dropped capabilities, read-only root and no host port
- **THEN** its process answers health and readiness probes and exits cleanly on SIGTERM.

### Requirement: Trusted publication

The publication workflow SHALL build a Linux amd64 image on approved events and label it with the Git SHA and release version when applicable.

#### Scenario: Pull request validation

- **WHEN** an untrusted pull request runs checks
- **THEN** the workflow verifies the image without package-write permission or publication.
