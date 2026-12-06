## Context

Durable bounded job storage

## Decisions

An opt-in private SQLite store SHALL enforce one owner process, atomic client-scoped deduplication, fifteen-minute queue and one-hour terminal lifetimes, reserved result space and automatic indexed cleanup, vacuum and checkpoint.

## Verification

queued work is retained until its deadline, interrupted running work is unknown, expired data is deleted and disk space is reclaimed without polling.
