## ADDED Requirements

### Requirement: Local version bump commit

The operator SHALL be able to request a patch, minor or major bump with one local command that commits only the updated root package.json.

#### Scenario: Prepare a release

- **WHEN** an operator selects a supported increment with a clean tracked manifest
- **THEN** the command creates a local Conventional Commit for the resulting version and leaves tagging and publication to the release workflow.

#### Scenario: Preserve operator work

- **WHEN** the manifest already has pending edits or the increment is unsupported
- **THEN** the command stops before changing the manifest or making a commit.
