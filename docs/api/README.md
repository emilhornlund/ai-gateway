# HTTP API

Use the generated [OpenAPI document](openapi.json) for request and response schemas. Regenerate it with `pnpm openapi`. The [operations table](../../README.md#operations) lists all methods and paths. The anonymous probes are `GET /api/v1/health` (200, status `ok`) and `GET /api/v1/ready` (200, `ready`, or 503, `unavailable`). Readiness is healthy when every required configured route has an available adapter and a successful local readiness check. With no routes configured, the process is ready and advertises no generation capabilities.

Generation, discovery and job polling require a client bearer token. Responses to errors carry a stable code, safe message and server-generated request ID. Generation requires an explicitly routed and locally ready adapter.

## Text and structured requests

Use `GET /api/v1/capabilities` to discover one entry per authorized operation/provider/model choice and its allowed reasoning efforts. Select a pair in the POST body:

```json
{"prompt":"Give a short greeting","route":{"provider":"codex","model":"gpt-6.2-sol"},"reasoningEffort":"low"}
```

The same `route` and `reasoningEffort` fields work on structured requests alongside `schema`. You may omit `route` when exactly one choice exists. Multiple choices require a selector. A partial or unknown pair, or an effort outside that pair’s configured list, returns HTTP 400 before inference. A failed selection never triggers another provider.

A configured text adapter receives `{"prompt":"Give a short greeting","reasoningEffort":"low"}`. The optional reasoning choice is low, medium or high and must be supported by the configured model. A successful response contains requestId, provider, model, data.text and usage when the provider supplies it.

Structured requests add a schema. The root must be a closed object. Declare properties, list every property in required and set additionalProperties to false. Supported children are closed objects, arrays with items, string, integer, number and boolean. The gateway allows at most 8 levels, 64 schema nodes and 32 properties per object. Property names start with an ASCII letter and contain up to 64 letters, digits or underscores. Prototype-sensitive keys, references, patterns, composition and unrecognized keywords are rejected. Validation never fetches references, adds defaults or coerces values.

```json
{"prompt":"Return a greeting","schema":{"type":"object","properties":{"greeting":{"type":"string"}},"required":["greeting"],"additionalProperties":false}}
```

Successful structured responses contain the independently validated JSON under data.value. Invalid, refused or incomplete results return INVALID_OUTPUT. A disabled operation returns CAPABILITY_UNAVAILABLE.

## Images

Configure an explicitly billed OpenAI image route with gpt-image-1 or gpt-image-1.5. Select png (default), jpeg or webp, quality low, medium (default) or high, and size 1024x1024 (default), 1536x1024 or 1024x1536. The Codex adapter has no image route. Each call generates one image. The gateway verifies the MIME type, dimensions and complete raster before returning base64. Image usage counts are provider-reported input and output tokens when available.

```sh
curl --fail-with-body --silent -H "Authorization: Bearer $GATEWAY_TOKEN" \
  -H 'Content-Type: application/json' --data '{"prompt":"A blue circle","format":"png"}' \
  "$GATEWAY_URL/api/v1/generate/image" | jq -er .data.base64 | base64 --decode > circle.png
```

The size budget covers the encoded JSON response. Base64 requires four bytes per three image bytes, plus envelope overhead. Raster verification may allocate about 6 MiB per active request in addition to compressed data, SDK JSON, encoded text and native decoder overhead. No URLs are fetched or files stored by the image adapter.

## Calling the service

Set GATEWAY_URL to the private service URL (or http://127.0.0.1:8080 locally) and supply GATEWAY_TOKEN securely in the calling environment. Inspect supported route options first.

```sh
curl --fail --silent -H "Authorization: Bearer $GATEWAY_TOKEN" "$GATEWAY_URL/api/v1/capabilities"
curl --fail --silent -H "Authorization: Bearer $GATEWAY_TOKEN" -H 'Content-Type: application/json' \
  --data '{"prompt":"Give a short greeting"}' "$GATEWAY_URL/api/v1/generate/text"
curl --fail --silent -H "Authorization: Bearer $GATEWAY_TOKEN" -H 'Content-Type: application/json' \
  --data '{"prompt":"Return a greeting","schema":{"type":"object","properties":{"greeting":{"type":"string"}},"required":["greeting"],"additionalProperties":false}}' \
  "$GATEWAY_URL/api/v1/generate/structured"
```

The [Node.js TypeScript example](../../examples/generate.ts) performs one selected operation at a time. Run it with `node examples/generate.ts text`, `node examples/generate.ts structured` or `node examples/generate.ts image`. Choose an enabled capability. Each invocation can consume provider quota. The image example creates circle.png exclusively in the current directory.

Synchronous generation success envelopes contain requestId, provider, model, data and optional usage (inputTokens/outputTokens). Model contains the resolved upstream identifier when reported, otherwise the server-configured identifier. Text data contains text, structured data contains value, and image data contains mimeType and base64. Errors carry error.code, error.message and error.requestId. See [failure handling and status codes](../operations/troubleshooting.md). A 500 INTERNAL_ERROR represents a sanitized unexpected service failure.

## Async generation

For text or structured generation, send the same JSON body with `Prefer: respond-async` and a UUID in `Idempotency-Key`. A 202 response includes `jobId`, `status`, and `pollUrl`; the `Location` header gives the same relative polling URL. The response includes `Preference-Applied: respond-async` and `Cache-Control: no-store`. Async image requests and async submissions with a missing or invalid UUID key return 400. Disconnecting after acceptance leaves the job queued or running. If the response is lost, resend the same operation and body with the original key. A different payload under that key returns 409. A new key requests new work.

Poll `GET /api/v1/jobs/{id}` with the submitting client's bearer token. Pending states are queued and running; respect Retry-After (two seconds). A succeeded job contains the normal result envelope. A failed job contains a sanitized error code. An outcome_unknown job may have reached the upstream provider; resubmission with a new key can incur additional usage. Polling returns HTTP 200 for every visible state, including failure. Read the `status` field before accessing `result` or `error.code`. Poll responses carry `Cache-Control: no-store`. An unknown or expired ID, a different client ID, a revoked operation permission or disabled job storage yields 404 JOB_NOT_FOUND for an authenticated caller. Terminal records expire after one hour, including their duplicate protection. Async storage is opt-in. Synchronous requests continue to cancel on disconnect.

With GATEWAY_URL and GATEWAY_TOKEN set, generate one key and keep it through any submission retries:

```sh
key=$(node -p 'crypto.randomUUID()')
curl --fail-with-body -sS -X POST "$GATEWAY_URL/api/v1/generate/text" \
  -H "Authorization: Bearer $GATEWAY_TOKEN" -H 'Content-Type: application/json' \
  -H 'Prefer: respond-async' -H "Idempotency-Key: $key" \
  -d '{"prompt":"Give a short greeting"}'
```

For a separate structured job, generate a fresh key once and submit the schema with the prompt:

```sh
structured_key=$(node -p 'crypto.randomUUID()')
curl --fail-with-body -sS "$GATEWAY_URL/api/v1/generate/structured" \
  -H "Authorization: Bearer $GATEWAY_TOKEN" -H 'Content-Type: application/json' \
  -H 'Prefer: respond-async' -H "Idempotency-Key: $structured_key" \
  -d '{"prompt":"Return a greeting","schema":{"type":"object","properties":{"greeting":{"type":"string"}},"required":["greeting"],"additionalProperties":false}}'
```

Both examples assume one configured route for the operation. With multiple choices, include the desired `route` in the body and reuse that same body on every retry. Set POLL_URL to the relative pollUrl from the 202 response, then run:

```sh
curl --fail-with-body -sS -H "Authorization: Bearer $GATEWAY_TOKEN" "$GATEWAY_URL$POLL_URL"
```
