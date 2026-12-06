## ADDED Requirements

### Requirement: Two default execution slots

The shared scheduler SHALL default to two simultaneous generations, eight waiting slots and the existing deadlines, with explicit overrides honored.

#### Scenario: Two default execution slots

- **WHEN** three requests overlap under default limits
- **THEN** two run concurrently and the third waits for cleanup.
