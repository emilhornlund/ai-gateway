## Context

A local derivative of the production image succeeded with the public certificates bundled in the pinned Node base. Its text and structured Codex routes passed before and after restart using the persistent credential volume.

## Decisions

Write the same public roots into the final runtime layer during build, root-owned and world-readable. Base image updates supply trust-store updates. Use the offline smoke to check exact certificate contents and the service user's access. Verify the resulting image separately with a credential-free HTTPS probe.

## Risks / Trade-offs

Root updates require a base-image refresh and rebuild. The live smoke demonstrates login persistence for the tested account, model and container restart; token renewal and upgrades require separate evidence.
