# HTTP API

Use the generated [OpenAPI document](openapi.json) for request and response schemas. Regenerate it with `pnpm openapi`. Health and readiness are local probes. Readiness is healthy when every required configured route has an available adapter and a successful local readiness check. With no routes configured, the process is ready and advertises no generation capabilities.

Generation and discovery deny anonymous requests. Responses to errors carry a stable code, safe message and server-generated request ID. Generation is unavailable until an adapter and execution controls are enabled.

## Text and structured requests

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
