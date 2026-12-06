## ADDED Requirements

### Requirement: Durable job operations

The deployment SHALL support a separate opt-in private jobs volume and verify crash recovery, single execution, retention and cleanup using network-isolated production containers.

#### Scenario: Durable job operations

- **WHEN** a container dies with completed, running and queued jobs on its volume
- **THEN** completed results survive until expiry, queued work runs once and interrupted work remains unknown without replay.
