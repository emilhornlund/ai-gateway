# Troubleshooting

| Symptom | Check and recovery |
| --- | --- |
| Startup rejects configuration | Check JSON syntax, documented route keys, model options, token entropy/length, duplicate client definitions and explicit billing mode. Errors omit secret values. |
| Health succeeds but readiness returns 503 | Inspect required routes. As the service UID, run the pinned Codex CLI login status with the service CODEX_HOME, or check provision of the optional API key. A missing optional route does not affect readiness. |
| 401 or 403 | Verify the bearer token and its assigned operations. After rotation update the caller and restart with the new credentials. |
| 400 or 413 | Reduce the request or select an advertised option. Validate structured schemas against the supported subset and configured byte limits. |
| 422 | Inspect authorized discovery and the explicit route table. Configure an adapter for the operation if required. |
| 429 | QUEUE_FULL means local admission is saturated. RATE_LIMITED means the upstream provider reported a limit. Reduce concurrent work or wait for quota recovery. |
| Job polling returns 404 JOB_NOT_FOUND | Use the returned polling URL and the owning client identity with permission for the original operation. Check that storage is enabled and the result is within its one-hour retention window. |
| Async submission returns 422 CAPABILITY_UNAVAILABLE | Check that GATEWAY_JOBS_DIR is configured and the requested text or structured route exists. |
| Async submission returns 409 | The same client already used this key for different input. Recover the original request or use a new key only for deliberately new work. |
| Async submission returns 503 JOB_STORAGE_FULL | Accepted jobs reserve room for their results. Inspect storage metrics and disk free space. Wait for retention cleanup or increase the storage budget and restart. Keep the same key on retry. |
| Job is outcome_unknown | The gateway lost certainty after dispatch. The upstream may have consumed quota. Polling is safe; a new submission with a fresh key can generate again. |
| 502 | INVALID_OUTPUT covers refusals, incomplete turns, malformed structured values and invalid images. PROVIDER_ERROR indicates an upstream execution failure. Use the request ID for correlation. |
| 504 | Queue wait or execution exceeded its deadline. Review budgets and load. Cancellation cannot guarantee that an upstream service stops billing immediately. |
| Codex login expires | Reauthenticate interactively with the protected volume and check local readiness again. The gateway never signs in or refreshes tokens itself. |
| Container terminates under load | Check memory and PID limits, concurrency and image dimensions. Start with one active generation. Keep scratch bounded and writable. |

No generation request is automatically retried by the gateway. An upstream failure or lost response can follow a completed billable call. Inspect account usage before manually repeating one. Use the last known-good SHA image with the same protected credential volume for rollback.
