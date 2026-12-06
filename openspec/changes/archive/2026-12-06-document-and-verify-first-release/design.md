## Context

Nine preceding changes are archived. The production image and providers have credential-free local checks.

## Goals / Non-Goals

Prove the shipped checkout and production container can be validated locally and give the operator precise live steps. Keep external authentication and deployment opt-in.

## Decisions

Compare the existing code, tests, OpenAPI and operational examples against the original plan. Address discrepancies with focused regression tests. Run a fresh install in a clean source snapshot and smoke deterministic requests against the compiled production dependencies in a confined container.

## Risks / Trade-offs

Mocks do not establish remote quota or access. Report local runtime evidence, upstream limitations and outstanding checks separately. Keep the temporary plan until the release checks pass.

The release audit identified missing capability option metadata, incomplete success log fields and runtime state paths outside per-turn scratch. Publish per-route reasoning allowlists and image options, log an allowlist of provider/model, queue outcome and usage fields, and direct Codex history, logs and SQLite state to disposable storage. Exercise these boundaries with request fixtures.
