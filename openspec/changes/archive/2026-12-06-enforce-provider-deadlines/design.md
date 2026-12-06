## Context

Admission uses scheduled aborts, and generation awaits a local readiness probe before dispatch. Time can elapse before a scheduled timer gets a turn.

## Decisions

Retain cancellation timers for active asynchronous work. Compare absolute expiry at each transition. Drain expired FIFO entries until a live waiter is admitted. Report late work as DEADLINE_EXCEEDED and hold the slot until cleanup completes.

## Verification

Use a controlled clock to advance past deadlines without executing timers. Exercise the official native CLI with a pending loopback response and cancel the isolated worker group. Run within the production container with no external network or credentials.
