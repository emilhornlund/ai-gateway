## MODIFIED Requirements

### Requirement: Durable job operations

The deployment SHALL provide one Compose file with separate private credentials and jobs volumes, enable durable jobs only when configured in the runtime environment, and verify crash recovery, single execution, retention and cleanup using network-isolated production containers.

#### Scenario: Durable job operations

- **WHEN** a container dies with completed, running and queued jobs on its volume
- **THEN** completed results survive until expiry, queued work runs once and interrupted work remains unknown without replay.

#### Scenario: Operator enables jobs

- **WHEN** the operator sets GATEWAY_JOBS_DIR to the jobs mount in the service runtime environment
- **THEN** the same Compose file supports durable submissions using the existing project jobs volume.
