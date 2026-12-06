## ADDED Requirements

### Requirement: Enforce deadlines at execution boundaries

Admission SHALL reject expired work at slot handoff, before invoking the provider following readiness, and before returning a successful result, even if a scheduled timer has not run.

#### Scenario: Late queue handoff

- **WHEN** a slot opens after a waiting request expires but before its timer runs
- **THEN** the gateway rejects that waiter and continues to the next eligible waiter.

#### Scenario: Deadline elapses during readiness or work

- **WHEN** readiness or an active turn completes after its deadline before timer delivery
- **THEN** the gateway rejects the request and never dispatches a generation call after expired readiness.
