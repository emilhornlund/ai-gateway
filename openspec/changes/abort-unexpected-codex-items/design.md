## Context

Waiting for the whole turn before rejecting a tool item permits subsequent work and unnecessary token use.

## Goals / Non-Goals

The adapter SHALL abort on the first observed item outside reasoning and agent messages, reject incomplete output, and preserve usage and error mapping.

## Decisions

Use the SDK event stream and a per-turn abort signal linked to caller cancellation. Retain the process group cleanup and existing sandbox. Events report activity and cannot guarantee prevention before the first event.

## Risks / Trade-offs

Retain the existing HTTP contract. Verify compatibility before rollout.

The pinned CLI advertises tools inside incremental input items. Restrict its bundled catalog during build, keep its model and billing metadata intact, and inspect both representations in the isolated smoke test.
