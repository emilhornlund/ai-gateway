## Context

The project uses Node 24, pnpm, SHA-pinned actions and a digest-pinned Debian slim base. The reference repository groups minor/patch changes and security updates separately.

## Goals / Non-Goals

Refresh supported stable dependencies and preserve provider, release and isolation behavior.

## Decisions

Adopt the reference schedule, cooldown and PR limit. Track Node types on the runtime major, and keep TypeScript within the current lint toolchain peer range. Verify the upgraded production image offline after building it.

## Risks / Trade-offs

Dependabot executes on GitHub after configuration reaches the default branch. Runtime tag and digest updates require verifying the image against the supported Node line.
