## ADDED Requirements

### Requirement: Recoverable shared scheduling

The scheduler SHALL preserve accepted FIFO order and share slots across synchronous and durable work, rechecking route, permissions and deadlines before invocation and never replaying an uncertain call.

#### Scenario: Recoverable shared scheduling

- **WHEN** the process restarts with running and queued jobs
- **THEN** queued work resumes after validation and running work is marked outcome_unknown without another invocation.
