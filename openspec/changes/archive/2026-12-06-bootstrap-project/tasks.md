# Tasks

## 1. Toolchain and development setup

- [x] 1.1 Pin Node and pnpm, install dependencies, commit the lockfile and document versions. Verify a fresh frozen install.
- [x] 1.2 Configure strict ESM TypeScript, ESLint, Prettier, EditorConfig and Vitest with all required package scripts. Run lint, format check and typecheck.
- [x] 1.3 Configure Git and Docker ignore patterns. Check representative secret, build and dependency paths against each exclusion set.

## 2. HTTP process

- [x] 2.1 Implement the Fastify factory and executable entry point. Build the production output and start it locally.
- [x] 2.2 Cover the liveness scenario with a Fastify injection test and document the probe. Verify its JSON and HTTP status without credentials.
- [x] 2.3 Update README setup commands and add basic CI. Run the documented frozen install, lint, formatting, typecheck, test and build steps and validate the active change.
