## Context

The workflows share a composite action and the release transfers an image between jobs.

## Goals / Non-Goals

Remove deprecated action runtimes while retaining the existing release boundary.

## Decisions

Resolve upstream release tags to full commit SHAs and inspect each action manifest. Record the version beside each pin. Keep the explicit pnpm installation and the current artifact format.

## Risks / Trade-offs

Hosted Check exercises checkout and setup. Validate artifact inputs statically because publication is operator controlled.

## Migration Plan

Push the verified change to main and inspect the resulting Check annotations.
