## Context

The registry already selects exactly one provider. Text and structured results are independently validated.

## Goals / Non-Goals

Map public Responses API fields, enforce token limits and normalize errors. Paid smoke tests are operator-controlled.

## Decisions

Require a configured openai route and an explicit billing flag. Construct the official client only when a key is available. Set retries to zero, fix the official base URL and use the admission signal and remaining deadline. Validate completed response content and usage.

## Risks / Trade-offs

Missing credentials degrade required readiness. Upstream refusals and incomplete outputs map to safe errors. Models must support configured options.
