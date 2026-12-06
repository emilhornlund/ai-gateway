# generation-admission Specification

## Purpose

Protect private generation operations and keep local resources bounded throughout request execution.

## Requirements

### Requirement: Authenticate before admission

The gateway SHALL authenticate a bearer token, derive the configured client identity and enforce its capability permissions before dispatch.

#### Scenario: Invalid or unauthorized client

- **WHEN** a caller supplies a wrong token or a valid token lacking the operation
- **THEN** the gateway returns 401 or 403 respectively without starting provider work.

### Requirement: Bound execution

The gateway SHALL limit payload size, concurrent work, queue capacity, queue wait and active execution time. Cancellation and shutdown SHALL remove waiting work and signal running work while holding its slot until termination.

#### Scenario: Saturated queue

- **WHEN** active and waiting capacity are occupied
- **THEN** the next request receives QUEUE_FULL without a provider call.

#### Scenario: Deadline or disconnect

- **WHEN** queued work expires or its client disconnects
- **THEN** the gateway removes the work before dispatch.

#### Scenario: Active work ignores immediate cancellation

- **WHEN** an active operation is aborted
- **THEN** its slot remains occupied until execution settles.

### Requirement: Metadata-only logging

The service SHALL log server-generated request identity and execution outcomes without credentials, payloads or raw provider errors.

#### Scenario: Provider fails with sensitive details

- **WHEN** a generation request fails
- **THEN** logs and the HTTP response omit the sensitive details.

### Requirement: Enforce deadlines at execution boundaries

Admission SHALL reject expired work at slot handoff, before invoking the provider following readiness, and before returning a successful result, even if a scheduled timer has not run.

#### Scenario: Late queue handoff

- **WHEN** a slot opens after a waiting request expires but before its timer runs
- **THEN** the gateway rejects that waiter and continues to the next eligible waiter.

#### Scenario: Deadline elapses during readiness or work

- **WHEN** readiness or an active turn completes after its deadline before timer delivery
- **THEN** the gateway rejects the request and never dispatches a generation call after expired readiness.

### Requirement: Two default execution slots

The shared scheduler SHALL default to two simultaneous generations, eight waiting slots and the existing deadlines, with explicit overrides honored.

#### Scenario: Two default execution slots

- **WHEN** three requests overlap under default limits
- **THEN** two run concurrently and the third waits for cleanup.
