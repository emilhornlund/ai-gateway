# Design

## Context

The HTTP process currently has only a local health route. This investigation establishes evidence for a later adapter.

## Goals / Non-Goals

Determine public API and runtime boundaries. Account login and inference require separate operator action.

## Decisions

Inspect package declarations and distributed implementation alongside official documentation. Exercise the actual SDK entry point without submitting a turn, so CI can detect incompatible upgrades without credentials.

## Risks / Trade-offs

Public option types establish request mapping. Process termination and tool isolation need separate runtime tests when implementing the adapter.
