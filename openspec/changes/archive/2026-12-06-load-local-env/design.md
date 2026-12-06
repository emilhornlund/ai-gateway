## Context

The compiled entry point already reads process.env. Node 24 supports optional env files.

## Goals / Non-Goals

Make local startup consume existing client and route settings with one command.

## Decisions

Use Node's native --env-file-if-exists flag on the package command. Inherited environment variables retain precedence and existing defaults apply without a file. Keep production container startup independent of the development file.
