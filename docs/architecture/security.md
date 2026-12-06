# Security model

The trust boundary is a private Linux container owned by one operator. Devices and processes on its Docker network can reach the HTTP server. Only health and readiness are anonymous. Protect traffic and tokens at the network boundary; the service uses HTTP inside that private network. Keep the gateway off public interfaces, public proxies and untrusted networks.

Generation and capability discovery require a bearer token. The gateway compares fixed-length SHA-256 token digests with timing-safe comparison. The operator assigns client IDs and operation permissions. Server route configuration selects the model and provider. Callers cannot supply credentials, endpoints, shell commands, workspace paths or tools.

Prompts and model output are untrusted. Structured requests use an allowlisted schema subset, with bounded depth and node counts and no remote resolution. Image output is checked for encoding, codec, dimensions and complete decode under a pixel limit. Provider content is never executed. Logs are constructed from allowlisted request, identity, route, timing, outcome and token-count metadata. Provider errors map to safe codes.

Use the supplied container settings, one credential volume per instance and a private scratch filesystem. Keep service secrets out of the image and repository. Fresh ephemeral SDK sessions, disabled broad tools and process isolation supplement the read-only filesystem. The credential-free inventory test inspects the actual pinned CLI request against a loopback fixture. Re-run it for runtime upgrades. SDK/runtime updates, account changes and host compromise remain operator trust considerations.

Input prompts are sent to the configured provider for inference. OpenAI Responses requests set store=false. Provider-side data handling remains subject to that provider and account's settings. The gateway has no application database or permanent prompt, response or media store.
