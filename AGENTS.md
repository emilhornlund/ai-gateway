# AGENTS.md

## Project

`emilhornlund/ai-gateway` is a private, self-hosted, provider-independent AI gateway and personal proof of concept running on the operator's NUC.

The primary objective is to integrate the official Codex SDK using supported ChatGPT account authentication without requiring an OpenAI API key.

Keep the service small, secure, maintainable and easy to operate. Use Node.js, TypeScript, Fastify, Zod, pnpm, Vitest and Docker.

The Codex SDK provider is the primary integration. Additional providers must remain independently configurable and must not introduce hidden billing or automatic fallback behavior.

## Execution and Git workflow

- Work autonomously on the current branch only when implementing an assigned plan. Do not switch/create branches, reset history, amend unrelated commits, discard user changes or push/merge/deploy without explicit instruction.
- Inspect repository status and existing code before editing. Preserve unrelated work. If the repository is new, establish the requested baseline and initialize OpenSpec using the installed version's documented setup. A prerequisite tooling/bootstrap commit is acceptable if needed; record it.
- Implement one cohesive OpenSpec change at a time. Follow the active plan's order and dependency boundaries. Do not batch multiple plan changes into one commit or archive before verification.
- For each change, follow this sequence:
  1. Create/propose a named OpenSpec change with clear scope, requirements, scenarios, design and task checklist. Inspect the actual installed workflow and CLI; use supported commands rather than guessing slash commands. Validate artifacts.
  2. Implement all tasks with tests and documentation. Keep the checklist current; check items only when completed and verified.
  3. Verify implementation against requirements and scenarios, run relevant tests and all repository quality gates. Use OpenSpec verification if installed, otherwise perform and record an equivalent requirements-to-code/test review. Resolve critical issues and material warnings before committing.
  4. Commit the implementation and active change artifacts together in one commit, e.g. `feat: add structured generation`.
  5. Archive the completed change using the supported OpenSpec workflow (for example `openspec archive <change-id> --yes` after confirming completion and validation). Merge delta specs into canonical specs; never skip validation or spec synchronization merely to make archiving succeed.
  6. Validate the resulting specs and archive, then commit the archive/spec changes separately, e.g. `docs(openspec): archive add-structured-generation`.
- Use Conventional Commits (`feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `ci`, `build`). Make commit messages specific. Keep implementation and archive commits separate and do not stage unrelated changes.
- If a provider, external service or environment introduces a technical blocker, investigate and resolve it where possible. Continue independent tasks where appropriate. Never fabricate passing tests or mark unimplemented behavior complete. Missing live credentials are not a reason to omit an SDK integration that can be implemented and verified using deterministic mocks.
- After completing the plan, run full verification, report commit IDs and archive names, and report unverified external steps. Remove temporary plans only as instructed by the plan or user; preserve permanent documentation and OpenSpec history.

## Architecture and implementation standards

- Use strict TypeScript and explicit boundary types. Prefer `unknown` plus narrowing over `any`; avoid unsafe type assertions, suppression comments and implicit error handling.
- Keep HTTP handlers thin. Place orchestration, limits and provider routing in services, and SDK calls in provider adapters. Use constructor/factory dependency injection for deterministic tests. Avoid speculative abstractions and unnecessary dependencies.
- Keep configuration centralized, typed, validated at startup and documented. Pin runtime/package manager versions, commit the lockfile and prefer official supported SDKs. Verify current upstream docs when using changing APIs; inspect installed SDK types.
- Validate input and output at boundaries. Derive schemas/types from a single source where practical. Validate structured AI output independently of provider guarantees; enforce safe schema limits. Treat model output as untrusted; do not evaluate it as code or execute it as a command.
- Expose only stable versioned contracts. Make provider/model options explicit and capability-aware. No hidden fallbacks, hidden billing, arbitrary SDK passthrough or application-specific logic in general gateway code.
- Write clear, focused JSDoc for exported public functions/interfaces and non-obvious invariants. Document parameters, returns, side effects, errors and cancellation semantics where useful; do not restate obvious type information. Keep comments accurate as behavior changes.
- Use predictable naming, small focused functions and consistent project conventions. Update existing abstractions rather than duplicating behavior. Prefer simple in-memory mechanisms until persistence or distributed execution is justified.

## Security and provider integration

- Treat the gateway as a private, single-operator experimentation service. Authenticate requests using an internal service token and enforce configured capability restrictions. Never accept provider credentials or arbitrary execution controls from callers. Do not expose the service publicly or connect it to other applications.
- The official Codex SDK is the primary AI provider and a mandatory implementation requirement. Use supported ChatGPT authentication and SDK interfaces. Investigate and document technical capabilities, limitations and runtime behavior. Do not substitute the standard OpenAI API for the Codex provider. Do not bypass provider limits or use private endpoints/token extraction.
- Do not sign in with the user's account, make paid calls, publish images or packages, or modify external repositories/infra during autonomous implementation without explicit authorization. Use SDK mocks and local fixtures for default tests. Do not silently substitute paid API usage for subscription usage.
- Never commit, print or expose credentials, token caches, API keys, prompts, model output, image payloads or sensitive provider errors. Redact logs, sanitize errors and exclude secret files from Git and Docker build context. Never use live credentials in CI by default.
- Enforce body/output/schema limits, bounded concurrency and queue length, timeouts, cancellation and graceful shutdown. Test actual work termination; no orphan agent processes. No privileged containers, Docker socket, unnecessary host mounts or broad agent tools. A read-only filesystem is not sufficient proof that tools are disabled.
- Run containers as non-root, with least privilege and private networking. Keep credentials protected and isolated; only the official provider runtime manages credential refreshes. Do not implement browser scraping or custom credential replay.

## Quality gates and tests

Establish and maintain these pnpm scripts in the bootstrap change. Their exact tooling is implementation-defined, but the behavior must be stable:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

- Add unit tests for business/service logic and provider mappings, and integration tests for HTTP contracts using Fastify injection. Cover success, boundaries, negative cases, cancellation, authorization, error mapping and redaction. Tests must be deterministic, isolated and independent of real AI accounts by default.
- Add Docker smoke tests and CI checks as the project grows. Use supported OpenSpec validation for active changes and canonical specs; consult installed `openspec --help` for exact flags. Validate generated OpenAPI against the actual API contract.
- Run affected tests while iterating and the full applicable suite before each implementation commit. Do not weaken tests, lower meaningful assertions or suppress failures simply to pass CI. Fix causes or explicitly report blockers.
- Live-provider and deployment tests are separate opt-in operator actions. A mocked test is not evidence that a provider account, model, quota or remote deployment works.

## Documentation

- Every behavior/configuration change updates relevant OpenSpec requirements, tests and documentation in the same implementation change.
- Keep README concise and accurate. Document architecture and provider decisions in `docs/architecture/`, API usage in `docs/api/`, operational configuration and runbooks in `docs/operations/`.
- Document new environment variables with defaults, allowed values, units, sensitivity and examples using placeholders. Document failures, unsupported capabilities, limitations, security assumptions and migration/rollback steps where applicable.
- Keep examples runnable and consistent with implemented routes and config. Do not advertise proposed features as available.
- At completion, report what changed, verification commands/results, commits, limitations and necessary manual follow-ups. Do not claim deployment, live-provider success or technical capabilities without evidence.

## Autonomous OpenSpec assignments

When the operator explicitly authorizes a complete plan, carry that authorization across proposal, application, in-scope artifact updates, verification, commits, synchronization and archive. Use the named skills in sequence. Continue automatically after each successful phase. Stop for unresolved technical blockers, material changes of scope or permissions outside the assignment. Archive only after verification and the implementation commit.
