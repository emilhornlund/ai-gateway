## Context

The registry currently stores one route per operation. Both text adapters already accept reasoningEffort and enforce operation-level routing and explicit billing.

## Goals / Non-Goals

Preserve legacy route objects and their request behavior. Support explicit text/structured selection across models and providers. Image keeps its single route.

## Decisions

Accept nonempty lists of distinct provider/model pairs. Use a strict nested route selector so both fields travel together. Missing selection is valid only for a single choice. Never retry another route. Validate effort against the selected route. Keep client grants operation-scoped; an enabled paid option is available to authorized clients of that operation.

## Risks / Trade-offs

Expanding an existing operation to multiple choices requires its callers to start sending selectors. Clients can discover choices before switching configuration. Restoring a single route re-enables implicit selection.
