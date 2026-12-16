# Configuration

`GATEWAY_ROUTES` is a non-secret JSON object. The default is `{}`. Allowed keys are text, structured and image. Each route requires a provider (codex or openai) and nonempty model ID. The optional boolean required defaults to true and controls the local readiness probe. An invalid table or missing registered adapter prevents startup. Example for a Codex route:

```json
{"text":{"provider":"codex","model":"OPERATOR_MODEL","required":true,"reasoningEfforts":["low","medium"]}}
```

For text and structured, configure a single route object or a nonempty array. Each provider/model pair must be unique within its operation. Image accepts a single object. Example local configuration (replace the second model with one available to your account):

```dotenv
GATEWAY_ROUTES={"text":[{"provider":"codex","model":"gpt-6.2-sol","reasoningEfforts":["low","medium"]},{"provider":"codex","model":"YOUR_OTHER_MODEL","reasoningEfforts":["high"]}],"structured":{"provider":"codex","model":"gpt-6.2-sol","reasoningEfforts":["low"]}}
```

With multiple choices, each request must select one explicitly. When migrating existing callers, send their original selector before adding the second route. Client permissions apply to the entire operation: adding a billed OpenAI option makes it selectable by every client authorized for that operation. All OpenAI options require the billing settings below.

An empty table disables all generation. The optional reasoningEfforts array allows model-specific low, medium and high settings for text or structured requests. Omit it to use the provider default and reject caller overrides. Model IDs may contain letters, digits, dot, colon, underscore and hyphen, up to 128 characters. Configure credentials separately from routing settings.

## Clients and limits

GATEWAY_CLIENTS is a sensitive JSON array, defaulting to an empty array that denies private operations. Each entry supplies a unique id (1–64 letters, digits, underscores or hyphens), a unique bearer token (32–256 URL-safe characters) and an operations array containing text, structured or image. Generate 32 random bytes for each client and encode as hex. Supply the array through a protected runtime secret. Rotate by replacing a token and restarting the process. Client identity comes from the matching token.

GATEWAY_LIMITS is a non-secret JSON object. Omitted entries use these defaults.

| Setting | Default | Range |
| --- | ---: | --- |
| active | 2 | 1–32 |
| waiting | 8 | 0–256 |
| queueMs | 30000 | 1–300000 ms |
| executionMs | 180000 | 1–900000 ms |
| bodyBytes | 1048576 | 1–16777216 bytes |
| promptBytes | 65536 | 1–1048576 bytes |
| schemaBytes | 32768 | 1–262144 bytes |
| outputBytes | 8388608 | 1–33554432 bytes |

Example: `{"active":1,"waiting":2}`. Expired queued calls never start. Active slots remain reserved during cancellation cleanup. Shutdown cancels synchronous calls. Durable jobs share these capacity limits, use a 15-minute queue lifetime and retain queued records across shutdown. The service does not retry generation.

GATEWAY_LIMITS.outputTokens defaults to 4096 and accepts 1–32768 tokens. Codex checks the reported completion usage before returning a result and rejects over-budget or unmetered turns. The pinned SDK has no upstream per-turn output token parameter, so this check cannot cap subscription consumption before the turn completes. The gateway applies independent execution deadlines and byte limits.

## Optional OpenAI API billing

The gateway creates the official OpenAI client only for an explicitly routed openai operation with GATEWAY_API_BILLING set to enabled and a nonempty OPENAI_API_KEY. Billing is disabled by default. A route without explicit billing approval fails startup; a missing key leaves an explicitly enabled provider locally unready. A key alone activates nothing. Use runtime secret injection. The adapter fixes the official API origin, disables SDK logging and retries, requests store=false and supplies the configured output-token limit.

To smoke test voluntarily, set a small token budget, configure one route and select a supported model in an account with an operator-approved spending budget. Use a short non-sensitive prompt and check the returned provider and usage. Usage fields are counts, not prices. A completed call can incur API charges independently of ChatGPT. Remove the route and billing setting to disable future API calls. CI uses an injected SDK transport.

## Provisioning a client

Generate a distinct token for each client in your secret manager. A client entry has the shape below; replace the placeholder before startup. Use a secret manager or mode-0600 runtime environment file, and give the caller only its own token. Clients may have zero permitted generation operations. Configure at most 128 clients and three operations per client. In Compose, leave GATEWAY_BIND unset to use the image's private-network binding.

```json
[{"id":"local-operator","token":"<replace-with-32-random-bytes-encoded-as-hex>","operations":["text","structured"]}]
```

GATEWAY_CODEX_HOME is a non-secret absolute path, defaulting to /var/lib/ai-gateway/codex; its contents are sensitive. OPENAI_API_KEY is an optional secret with no default. GATEWAY_API_BILLING is unset by default and must equal enabled for a paid route. See [private deployment](deployment.md) for the network bind and credential volume.

Each object in GATEWAY_ROUTES, GATEWAY_CLIENTS and GATEWAY_LIMITS must have unique property names. Repeating a route, provider or budget field fails startup even when one spelling uses a JSON escape. Structured request schema bytes are checked before compiling the restricted validator. An oversized schema returns HTTP 413.

## Job storage

Set `GATEWAY_JOBS_DIR` to an absolute, private directory owned by the service user to enable durable job storage. Omit it to keep storage disabled. One gateway process owns the directory at a time. `GATEWAY_JOB_STORAGE_BYTES` defaults to 268435456 (256 MiB); allowed values are integer bytes from 1 MiB to 1 TiB. Leave additional free space for the SQLite journal and filesystem metadata. Job payloads and results are sensitive. Protect this directory separately from provider credentials.

## Local listener

Run `GATEWAY_PORT=8081 pnpm start` after building to share a host with another
service on 8080. This optional, non-secret TCP port accepts decimal integers
from 1 through 65535 without leading zeros. Unset it and restart to restore
8080. Keep the default for the container health check.
