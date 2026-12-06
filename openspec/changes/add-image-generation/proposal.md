## Why

Image generation needs explicit limits and capability-aware options before a paid provider can return image payloads.

## What Changes

Enable one image per request on supported OpenAI image models. Check base64, media type, dimensions and byte limits before returning it.

## Capabilities

### New Capabilities

- `image-generation` owns single-image output and supported option combinations.

### Modified Capabilities

## Impact

Extends the image route and OpenAI adapter. The pinned Codex SDK has no typed single-image generation output.
