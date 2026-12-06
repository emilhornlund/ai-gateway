## ADDED Requirements

### Requirement: Release version matches the package

The manual release SHALL require the requested stable tag to equal v followed by the exact root package.json version of the selected commit before registry login, candidate preparation or publication.

#### Scenario: Matching stable version

- **WHEN** package.json declares version 1.2.3 and the operator requests v1.2.3
- **THEN** the release passes the version check.

#### Scenario: Version mismatch

- **WHEN** the requested tag differs or the manifest does not supply a valid version string
- **THEN** the release fails before any image, Git tag or GitHub Release is published.
