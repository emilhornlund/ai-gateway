# Configuration

`GATEWAY_ROUTES` is a non-secret JSON object. The default is `{}`. Allowed keys are text, structured and image. Each route requires a provider (codex or openai) and nonempty model ID. The optional boolean required defaults to true and controls the local readiness probe. An invalid table or missing registered adapter prevents startup. Example for a future configured adapter:

```json
{"text":{"provider":"codex","model":"OPERATOR_MODEL","required":true}}
```

The current production factory accepts the empty configuration. Configure credentials separately from routing settings.

## Clients and limits

GATEWAY_CLIENTS is a sensitive JSON array, defaulting to an empty array that denies private operations. Each entry supplies a unique id (1–64 letters, digits, underscores or hyphens), a unique bearer token (32–256 URL-safe characters) and an operations array containing text, structured or image. Generate 32 random bytes for each client and encode as hex. Supply the array through a protected runtime secret. Rotate by replacing a token and restarting the process. Client identity comes from the matching token.

GATEWAY_LIMITS is a non-secret JSON object. Omitted entries use these defaults.

| Setting | Default | Range |
| --- | ---: | --- |
| active | 1 | 1–32 |
| waiting | 8 | 0–256 |
| queueMs | 30000 | 1–300000 ms |
| executionMs | 180000 | 1–900000 ms |
| bodyBytes | 1048576 | 1–16777216 bytes |
| promptBytes | 65536 | 1–1048576 bytes |
| schemaBytes | 32768 | 1–262144 bytes |
| outputBytes | 8388608 | 1–33554432 bytes |

Example: `{"active":1,"waiting":2}`. Expired queued calls never start. Active slots remain reserved during cancellation cleanup. Shutdown aborts waiting and active calls. The service does not retry generation.

GATEWAY_LIMITS.outputTokens defaults to 4096 and accepts 1–32768 tokens. Codex checks the reported completion usage before returning a result and rejects over-budget or unmetered turns. The pinned SDK has no upstream per-turn output token parameter, so this check cannot cap subscription consumption before the turn completes. The gateway applies independent execution deadlines and byte limits.

## Optional OpenAI API billing

The gateway creates the official OpenAI client only for an explicitly routed openai operation with GATEWAY_API_BILLING set to enabled and a nonempty OPENAI_API_KEY. Billing is disabled by default. A route without explicit billing approval fails startup; a missing key leaves an explicitly enabled provider locally unready. A key alone activates nothing. Use runtime secret injection. The adapter fixes the official API origin, disables SDK logging and retries, requests store=false and supplies the configured output-token limit.

To smoke test voluntarily, set a small token budget, configure one route and select a supported model in an account with an operator-approved spending budget. Use a short non-sensitive prompt and check the returned provider and usage. Usage fields are counts, not prices. A completed call can incur API charges independently of ChatGPT. Remove the route and billing setting to disable future API calls. CI uses an injected SDK transport.
