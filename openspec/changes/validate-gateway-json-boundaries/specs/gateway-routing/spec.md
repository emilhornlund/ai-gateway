## ADDED Requirements

### Requirement: Unambiguous configuration objects

Startup SHALL reject repeated property names in each JSON configuration object, including equivalent escaped spellings, before any provider can be used.

#### Scenario: Conflicting provider assignments

- **WHEN** a configured capability contains two provider keys or the routing table repeats a capability
- **THEN** startup fails with a sanitized configuration error.
