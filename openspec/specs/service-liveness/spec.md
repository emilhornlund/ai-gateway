# service-liveness Specification

## Purpose

Allow local operators and container probes to check whether the gateway HTTP process responds independently of provider availability.

## Requirements

### Requirement: Process liveness probe

The service SHALL answer an unauthenticated GET to /api/v1/health with HTTP 200 and a JSON object containing status equal to "ok", without contacting a provider.

#### Scenario: Probe without provider credentials

- **WHEN** a local probe requests /api/v1/health from a running gateway with no provider credentials
- **THEN** the gateway returns HTTP 200 and {"status":"ok"} without making any upstream request.
