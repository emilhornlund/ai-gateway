## Context

Route schemas and the registry exist. No production adapter is registered.

## Goals / Non-Goals

Authenticate each request locally and ensure one process owns its in-memory admission queue. Distributed scheduling is outside the release.

## Decisions

Compare fixed-length token hashes using timing-safe comparison. Use strict startup schemas for all limits and permissions. Admit waiting jobs FIFO. Propagate a single abort signal and track active jobs until their promises settle. Reject waiting jobs on shutdown. Construct logs from safe fields only.

## Risks / Trade-offs

A provider may ignore cancellation. Its slot must remain occupied, and each concrete adapter must verify bounded termination. Process shutdown signals initiate cancellation before Fastify drains sockets.
