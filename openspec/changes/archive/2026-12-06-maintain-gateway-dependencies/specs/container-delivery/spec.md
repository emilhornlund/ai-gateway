## ADDED Requirements

### Requirement: Scheduled dependency updates

The repository SHALL configure weekly dependency update checks for root npm packages, GitHub Actions and the Docker base image, with grouped minor and patch updates and separate security updates.

#### Scenario: Dependency maintenance

- **WHEN** Dependabot checks supported dependencies
- **THEN** version updates use a seven-day cooldown and each ecosystem permits five open version-update pull requests, with Node type updates restricted to the supported runtime major.
