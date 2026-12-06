## Context

Configuration uses strict Zod objects after JSON.parse. At that point duplicate keys have already been overwritten.

## Decisions

Use a shared settings reader. Allow only syntactically valid JSON, then check decoded property names per object before validating the result. Retain sanitized setting-specific errors. Measure structured schema JSON bytes before constructing its bounded validator; an unrepresentably deep JSON tree fails closed.

## Verification

Test duplicate route and provider keys, escaped equivalents, client and budget settings and valid keys in different scopes. Exercise an oversized invalid schema through HTTP with a ready fixture provider.
