## Context

Durable job operations

## Decisions

The deployment SHALL support a separate opt-in private jobs volume and verify crash recovery, single execution, retention and cleanup using network-isolated production containers.

## Verification

completed results survive until expiry, queued work runs once and interrupted work remains unknown without replay.
