## Why

Main pushes currently attempt publication independently of repository checks. Operators need a deliberate, recoverable release boundary.

## What Changes

Unify credential-free CI and add a manually versioned release from main. Transfer the verified image into an isolated publishing job and record its digest in the GitHub Release.

## Capabilities

### Modified Capabilities

- `container-delivery`: change publication triggers and specify retry behavior.

## Impact

GitHub Actions, GHCR image tags and the operator release runbook. No runtime API changes.
