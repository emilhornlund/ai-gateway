## Why

Waiting for the whole turn before rejecting a tool item permits subsequent work and unnecessary token use.

## What Changes

The adapter SHALL abort on the first observed item outside reasoning and agent messages, reject incomplete output, and preserve usage and error mapping.

## Capabilities

### Modified Capabilities

- codex-generation

## Impact

Use the SDK event stream and a per-turn abort signal linked to caller cancellation. Retain the process group cleanup and existing sandbox. Events report activity and cannot guarantee prevention before the first event.

Constrain the model catalog and verify nested tool descriptors in the SDK fixture.
