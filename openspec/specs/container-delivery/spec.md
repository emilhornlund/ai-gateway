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

The repository SHALL verify pull requests targeting main and pushes to main with read-only permissions. Only a manually requested stable version on main SHALL publish the tested Linux amd64 image and a GitHub Release for the selected commit.

#### Scenario: Pull request validation

- **WHEN** a pull request targeting main or a main push runs CI
- **THEN** repository gates and the container smoke run without publication.

#### Scenario: Versioned release

- **WHEN** an operator releases a validated vMAJOR.MINOR.PATCH from main
- **THEN** the commit SHA and version image tags resolve to the tested digest and the GitHub Release references that digest and tags the same commit.

#### Scenario: Retry after partial publication

- **WHEN** publication resumes for the same version and commit
- **THEN** matching published state is reused and conflicting tags or release metadata stop publication without overwriting them.

### Requirement: Native TLS trust in the production image

The production image SHALL contain a public CA bundle readable by its non-root runtime user at /etc/ssl/certs/ca-certificates.crt, populated from the pinned Node runtime's public roots.

#### Scenario: Offline smoke checks native trust

- **WHEN** the production container runs without external networking or credentials
- **THEN** the runtime user can read the complete bundled public roots from the standard system path.

### Requirement: Supported GitHub Actions runtime

The Check and Release workflows and their shared verification action SHALL pin external JavaScript actions to full commit SHAs declaring the Node.js 24 runtime.

#### Scenario: Action dependency refresh

- **WHEN** an external action is updated
- **THEN** its selected revision declares node24 and supports the inputs used by the workflow.

### Requirement: Release version matches the package

The manual release SHALL require the requested stable tag to equal v followed by the exact root package.json version of the selected commit before registry login, candidate preparation or publication.

#### Scenario: Matching stable version

- **WHEN** package.json declares version 1.2.3 and the operator requests v1.2.3
- **THEN** the release passes the version check.

#### Scenario: Version mismatch

- **WHEN** the requested tag differs or the manifest does not supply a valid version string
- **THEN** the release fails before any image, Git tag or GitHub Release is published.

### Requirement: Local version bump commit

The operator SHALL be able to request a patch, minor or major bump with one local command that commits only the updated root package.json.

#### Scenario: Prepare a release

- **WHEN** an operator selects a supported increment with a clean tracked manifest
- **THEN** the command creates a local Conventional Commit for the resulting version and leaves tagging and publication to the release workflow.

#### Scenario: Preserve operator work

- **WHEN** the manifest already has pending edits or the increment is unsupported
- **THEN** the command stops before changing the manifest or making a commit.

### Requirement: Scheduled dependency updates

The repository SHALL configure weekly dependency update checks for root npm packages, GitHub Actions and the Docker base image, with grouped minor and patch updates and separate security updates.

#### Scenario: Dependency maintenance

- **WHEN** Dependabot checks supported dependencies
- **THEN** version updates use a seven-day cooldown and each ecosystem permits five open version-update pull requests, with Node type updates restricted to the supported runtime major.

### Requirement: Durable job operations

The deployment SHALL provide one Compose file with separate private credentials and jobs volumes, enable durable jobs only when configured in the runtime environment, and verify crash recovery, single execution, retention and cleanup using network-isolated production containers.

#### Scenario: Durable job operations

- **WHEN** a container dies with completed, running and queued jobs on its volume
- **THEN** completed results survive until expiry, queued work runs once and interrupted work remains unknown without replay.

#### Scenario: Operator enables jobs

- **WHEN** the operator sets GATEWAY_JOBS_DIR to the jobs mount in the service runtime environment
- **THEN** the same Compose file supports durable submissions using the existing project jobs volume.
