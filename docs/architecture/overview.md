# Architecture

Fastify owns HTTP transport and the versioned schemas. Zod schemas define private payloads, normalized results and the generated OpenAPI shapes. Authentication binds a server-generated request ID to a configured client and capability. Discovery reads the same route table used for execution.

The generation service checks limits and the route's allowed options, builds the independent structured validator when applicable, and submits a callback to FIFO admission. Admission grants a slot with an absolute deadline and abort signal. A slot remains occupied until adapter cleanup completes. A synchronous caller’s disconnect, deadline or process shutdown signals cancellation. Expired and cancelled waiters consume no provider call.

With job storage enabled, text and structured submissions can persist a selected route and request in SQLite before returning HTTP 202. The job scheduler shares admission capacity with synchronous generation. Accepted jobs survive caller disconnects. After restart the scheduler recovers queued work within its 15-minute queue lifetime and marks interrupted running jobs `outcome_unknown`. [Submission and polling](../api/README.md#async-generation)

The registry resolves one configured provider/model pair per request. A single configured pair is implicit. Multiple text or structured routes require an explicit selector, and each pair has its own allowed reasoning efforts. Adapters return normalized data and optional usage. The service validates these values and the final byte budget before responding. Provider SDK types stay inside adapter modules. Fake adapters and transport fixtures enter only through construction in tests.

Codex runs one disposable Linux worker process group per turn. Its explicit environment excludes gateway tokens and API credentials. The optional OpenAI provider uses a fixed HTTPS origin, a bounded response reader and no SDK retries. Local readiness checks use the runtime login status for Codex and key presence for OpenAI. Neither proves model access, account balance or upstream health.
