## MODIFIED Requirements

### Requirement: Trusted publication

The repository SHALL verify pull requests targeting main and pushes to main with read-only permissions. Only a manually requested stable version on main SHALL publish the tested Linux amd64 image and a GitHub Release for the selected commit.

#### Scenario: Pull request validation

- **WHEN** a pull request targeting main or a main push runs CI
- **THEN** repository gates and the container smoke run without publication.

#### Scenario: Versioned release

- **WHEN** an operator releases a validated vMAJOR.MINOR.PATCH from main
- **THEN** the commit SHA and version image tags resolve to the tested digest and the GitHub Release references that digest and tags the same commit.

#### Scenario: Retry after partial publication

- **WHEN** publication resumes for the same version and commit
- **THEN** matching published state is reused and conflicting tags or release metadata stop publication without overwriting them.
