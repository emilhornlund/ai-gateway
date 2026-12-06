# Configuration

`GATEWAY_ROUTES` is a non-secret JSON object. The default is `{}`. Allowed keys are text, structured and image. Each route requires a provider (codex or openai) and nonempty model ID. The optional boolean required defaults to true and controls the local readiness probe. An invalid table or missing registered adapter prevents startup. Example for a future configured adapter:

```json
{"text":{"provider":"codex","model":"OPERATOR_MODEL","required":true}}
```

The current production factory accepts the empty configuration. Configure credentials separately from routing settings.
