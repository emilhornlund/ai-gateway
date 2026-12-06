## Context

Recoverable shared scheduling

## Decisions

The scheduler SHALL preserve accepted FIFO order and share slots across synchronous and durable work, rechecking route, permissions and deadlines before invocation and never replaying an uncertain call.

## Verification

queued work resumes after validation and running work is marked outcome_unknown without another invocation.
