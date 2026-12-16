## ADDED Requirements

### Requirement: Discover the documented HTTP surface

The README SHALL list the method and path of every operation in the generated OpenAPI contract. The API guide SHALL describe access to probes, generation, discovery and job polling.

#### Scenario: Locate an accepted job

- **WHEN** a caller uses the README to look up an accepted job
- **THEN** the operations table identifies the polling endpoint and the linked API guide explains ownership and operation permission checks
