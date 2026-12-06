# Verification

The shared entry point reads package.json after confirming the dispatch SHA, before registry login. A matching stable tag reaches the mocked publisher. Both prepare and publish reject mismatched, prefixed, non-string, absent and malformed version data, with only the local Git SHA check executed. The runbook gives the required commit and dispatch order.

All six release tests, 25 application tests, frozen install, lint, formatting, type checking, production build, OpenAPI validation and drift check, actionlint, strict OpenSpec validation and the Linux amd64 container build and smoke passed locally.
