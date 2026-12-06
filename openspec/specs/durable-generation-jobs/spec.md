# durable-generation-jobs Specification

## Purpose

Retain accepted generation jobs and their results privately for a bounded time and recover them safely across gateway restarts.

## Requirements

### Requirement: Durable bounded job storage

An opt-in private SQLite store SHALL enforce one owner process, atomic client-scoped deduplication, fifteen-minute queue and one-hour terminal lifetimes, reserved result space and automatic indexed cleanup, vacuum and checkpoint.

#### Scenario: Durable bounded job storage

- **WHEN** the operator restarts the store or leaves it idle
- **THEN** queued work is retained until its deadline, interrupted running work is unknown, expired data is deleted and disk space is reclaimed without polling.

### Requirement: Recoverable shared scheduling

The scheduler SHALL preserve accepted FIFO order and share slots across synchronous and durable work, rechecking route, permissions and deadlines before invocation and never replaying an uncertain call.

#### Scenario: Recoverable shared scheduling

- **WHEN** the process restarts with running and queued jobs
- **THEN** queued work resumes after validation and running work is marked outcome_unknown without another invocation.
