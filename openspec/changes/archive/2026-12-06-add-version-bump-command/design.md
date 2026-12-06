## Context

Release expects a stable version matching the root manifest. Its workflow owns tag creation and publication.

## Goals / Non-Goals

Provide patch, minor and major increments using the existing package toolchain. Leave publication to the existing manual workflow.

## Decisions

Use npm version with lifecycle scripts, lockfile updates and Git tagging disabled. Require an unmodified tracked manifest, scope the commit to that file and preserve unrelated staged work. Restore the manifest if the bump commit fails.

## Migration Plan

Document the new optional command alongside the existing manual dispatch instructions.
