import { readJsonSetting } from "./config.js";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { GatewayError, operation, type Operation } from "./contracts.js";

const integer = (max: number, initial: number) =>
  z.int().min(1).max(max).default(initial);
const limits = z.strictObject({
  active: integer(32, 2),
  waiting: z.int().min(0).max(256).default(8),
  queueMs: integer(300000, 30000),
  executionMs: integer(900000, 180000),
  bodyBytes: integer(16777216, 1048576),
  promptBytes: integer(1048576, 65536),
  schemaBytes: integer(262144, 32768),
  outputTokens: integer(32768, 4096),
  outputBytes: integer(33554432, 8388608),
});
export type Limits = z.infer<typeof limits>;
const client = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  token: z.string().regex(/^[A-Za-z0-9._~-]{32,256}$/),
  operations: z.array(operation).max(3),
});
/** Validates byte, token, queue and time budgets before the server starts. */
export function readLimits(raw?: string) {
  return readJsonSetting(limits, raw ?? "{}", "GATEWAY_LIMITS");
}
const hash = (token: string) => createHash("sha256").update(token).digest();
/** Builds a local verifier storing token digests and client permissions. */
export function authenticator(raw?: string) {
  const clients = readJsonSetting(
    z.array(client).max(128),
    raw ?? "[]",
    "GATEWAY_CLIENTS",
  );
  if (
    new Set(clients.map((c) => c.id)).size !== clients.length ||
    new Set(clients.map((c) => c.token)).size !== clients.length
  )
    throw new Error("Duplicate gateway client");
  const records = clients.map(({ id, token, operations }) => ({
    id,
    digest: hash(token),
    operations,
  }));
  const authenticate = (header: string | undefined) => {
    const match = /^Bearer ([A-Za-z0-9._~-]{32,256})$/i.exec(header ?? "");
    if (!match?.[1]) throw new GatewayError("UNAUTHENTICATED");
    const digest = hash(match[1]);
    const record = records.find((r) => timingSafeEqual(r.digest, digest));
    if (!record) throw new GatewayError("UNAUTHENTICATED");
    return { id: record.id, operations: record.operations };
  };
  return Object.assign(authenticate, {
    permits: (id: string, op: Operation) =>
      records.some((r) => r.id === id && r.operations.includes(op)),
  });
}
/** Enforces the limit in UTF-8 bytes, including multibyte input. */
export function checkBytes(value: string, max: number) {
  if (Buffer.byteLength(value) > max)
    throw new GatewayError("PAYLOAD_TOO_LARGE");
}
