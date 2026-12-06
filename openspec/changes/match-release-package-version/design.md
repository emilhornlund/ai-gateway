## Context

Both release jobs invoke the same Python entry point and verify the dispatch SHA before registry access.

## Goals / Non-Goals

Require an exact package version match while retaining the existing stable tag grammar. Version bumps remain a separate commit by the operator.

## Decisions

Read the root package manifest in the shared preflight after verifying HEAD. Compare its version directly with the requested tag minus its leading v. Fail closed on missing or invalid data.

## Risks / Trade-offs

An incorrect dispatch must be replaced with a corrected dispatch. Rerunning the same inputs cannot fix a mismatch.

## Migration Plan

Document bumping the package version on main before dispatch.
