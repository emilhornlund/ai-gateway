## Context

The compiled Node process and adapters already run locally and Codex isolation tests use rootless containers.

## Goals / Non-Goals

Target linux/amd64, support health probes and graceful termination, and keep the runtime image free of development dependencies and credentials.

## Decisions

Pin the base image by digest. Build and prune dependencies in separate stages. Use container init, read-only root, bounded temporary storage and an external private network without host publication. Publish only trusted release events with minimum package permissions.

## Risks / Trade-offs

Native SDK and decoder dependencies are platform-specific. Verify the Linux x64 build locally. Registry publication and production network provisioning remain operator actions.
