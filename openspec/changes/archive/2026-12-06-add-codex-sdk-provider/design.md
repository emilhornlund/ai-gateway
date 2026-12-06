## Context

The pinned SDK executes a native CLI, buffers stderr and exposes AbortSignal but no process-tree exit handle.

## Goals / Non-Goals

Support text and independently validated structured generation without an API key. Keep credentials under exclusive runtime management.

## Decisions

Launch a Node worker in its own POSIX process group and send the validated request over IPC. Pass an allowlisted environment and private scratch path. Enforce deadline by killing the process group and await worker closure before cleanup. Use SDK controls, an ephemeral session, disabled optional tools and read-only sandbox. Query the pinned CLI for local login status. Never return worker errors or logs directly.

## Risks / Trade-offs

CLI features and available tools can vary by version. Exercise the effective configuration in a least-privilege container without credentials before archiving. Keep live account smoke separate.
