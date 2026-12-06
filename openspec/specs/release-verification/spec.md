# release-verification Specification

## Purpose

Give operators repeatable, credential-free release evidence and a clear path to manual authentication and private deployment.

## Requirements

### Requirement: Reproducible verification and handoff

The project SHALL document shipped API contracts, settings, security assumptions, failure recovery, deployment, rollback, SDK limitations and actual verification evidence.

#### Scenario: Operator evaluates a release

- **WHEN** an operator follows the release verification guide from a clean checkout
- **THEN** the frozen install, repository gates, generated contract and production container can be verified without a live account.

#### Scenario: Operator enables generation

- **WHEN** an operator chooses subscription or paid generation
- **THEN** the guides describe the required authentication, explicit routing and billing settings and distinguish local readiness from upstream availability.

#### Scenario: Release contract audit

- **WHEN** an operator checks authorized discovery and reviews a completed generation
- **THEN** discovery lists the options accepted for that route and logs include its provider, model, queue outcome and available usage without request or result content.
