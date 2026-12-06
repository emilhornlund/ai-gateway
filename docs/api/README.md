# HTTP API

Use the generated [OpenAPI document](openapi.json) for request and response schemas. Regenerate it with `pnpm openapi`. Health and readiness are local probes. Readiness is healthy when every required configured route has an available adapter and a successful local readiness check. With no routes configured, the process is ready and advertises no generation capabilities.

Generation and discovery deny anonymous requests. Responses to errors carry a stable code, safe message and server-generated request ID. Generation is unavailable until an adapter and execution controls are enabled.
