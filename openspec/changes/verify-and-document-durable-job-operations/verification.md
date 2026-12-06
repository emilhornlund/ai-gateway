# Verification

The local Linux amd64 production image passed the network-isolated smoke with non-root execution, a read-only root filesystem and a fresh private jobs volume. The smoke killed the gateway process with SIGKILL while one job was completed, another running and a duplicate-submitted third job queued. On restart, the completed result was available, the interrupted job was outcome_unknown, and the recovered job succeeded. The fixture provider ledger recorded one invocation per logical job. With a controlled clock, periodic idle maintenance removed all job rows, verified through a separate SQLite connection after shutdown.

Real-file tests checked a 150-record expiry backlog, mixed live states, cleared terminal payloads and reservations, offline expiry, single-instance locking, and repeated fill/expire cycles measuring database and WAL sizes. HTTP tests exercised a lost acceptance, concurrent same-key retries, conflict handling, authorization, structured output, retention and pending poll headers.

The Compose override rendered with separate jobs and credentials volumes, no published port and a read-only root. Confirmed shutdown waits for active cleanup and recovered work respects its original result reservation even if runtime output limits increase.

Frozen dependency installation, lint, formatting, strict TypeScript, all 42 application tests, six release tests, build, OpenAPI generation/validation/parity, actionlint, strict OpenSpec validation and the production container contract, tool-inventory, cancellation and job-recovery smokes passed. All providers used for generation were credential-free fixtures.
