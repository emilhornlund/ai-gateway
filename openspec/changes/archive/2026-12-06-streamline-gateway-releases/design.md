## Context

The previous workflow rebuilt the image in the publishing job and published on main pushes.

## Goals / Non-Goals

Verify the selected commit and Linux amd64 image before granting publication credentials. Deployment remains operator controlled.

## Decisions

Use a shared composite verification action. Serialize release runs, validate a stable version, preserve the SHA-tagged registry manifest across retries and transfer a digest-checked image between jobs. Verify existing commit and version bindings before writing. Publish the release last with a pullable digest reference.

## Risks / Trade-offs

GHCR and GitHub have independent writes. Recover by rerunning the same commit and version. External writers with package permissions must respect reserved tags.

## Migration Plan

Replace the automatic publisher. Retain prior images and allow operators to roll back by digest.
