## Context

Both deployment modes use the same service and security settings.

## Goals / Non-Goals

Provide one deployment example while retaining explicit activation of durable storage.

## Decisions

Keep the existing volume name, mount point and runtime env file. An unused named volume may exist on synchronous installations. The gateway opens SQLite only when the directory is configured.

## Migration

Keep the same Compose project and volumes. Move the directory setting from the override into .env.runtime before recreating the service.
