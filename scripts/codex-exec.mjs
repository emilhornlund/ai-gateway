#!/usr/bin/env node
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const cli = require.resolve("@openai/codex/bin/codex.js");
const [command, ...args] = process.argv.slice(2);
if (command !== "exec") process.exit(2);
process.execve(
  process.execPath,
  [
    process.execPath,
    cli,
    "exec",
    "--ephemeral",
    "--ignore-user-config",
    "--ignore-rules",
    ...args,
  ],
  process.env,
);
