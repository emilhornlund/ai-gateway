## ADDED Requirements

### Requirement: Supported GitHub Actions runtime

The Check and Release workflows and their shared verification action SHALL pin external JavaScript actions to full commit SHAs declaring the Node.js 24 runtime.

#### Scenario: Action dependency refresh

- **WHEN** an external action is updated
- **THEN** its selected revision declares node24 and supports the inputs used by the workflow.
