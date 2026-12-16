## Context

Local clients may already occupy port 8080.

## Goals / Non-Goals

The gateway SHALL listen on GATEWAY_PORT when supplied, default to 8080 when absent and reject values outside decimal 1–65535.

## Decisions

Parse a decimal TCP port at startup, retaining the existing bind restrictions and container defaults. Unset the override to roll back.

## Risks / Trade-offs

Retain the existing HTTP contract. Verify compatibility before rollout.
