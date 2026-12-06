## Context

The HTTP contract has an image endpoint, but no adapter supports it.

## Goals / Non-Goals

Provide bounded base64 data with verified media type, avoiding remote URLs and permanent files.

## Decisions

Restrict generation to documented GPT Image model options. Bound the raw SDK response before parsing, validate canonical base64 before decoding, and inspect and decode with a strict pixel limit. Use the existing execution path and explicit billing mode.

## Risks / Trade-offs

Image decoding uses memory in addition to the base64 envelope. Restrict decoded dimensions and concurrency and document the headroom required.
