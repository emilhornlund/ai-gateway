# Verification

| Scenario | Evidence |
| --- | --- |
| Pull request and main validation | Inspected event filters and permissions. Both events invoke the same composite gate and container smoke. Actionlint passed. |
| Versioned release | Reviewed main and SHA guards, source and architecture checks, upload/download boundary, digest comparison, Git ref creation and release notes. The Docker-format Linux amd64 production image passed local smoke under Podman. A local Skopeo manifest transfer retained the digest and the re-imported image passed the smoke. |
| Partial publication | Four Python tests covered malformed versions, changed artifacts, conflicting remote state, interruptions before each write, and a completed rerun with zero further writes. |

Frozen install, lint, formatting, strict TypeScript, all 25 Vitest tests, production build, OpenAPI validation and drift check, and strict OpenSpec validation passed. The workflow and operator instructions agree on permissions, trigger, tags, recovery and rollback. Hosted Actions, package access and live release publication require a subsequent operator run.
